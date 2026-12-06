"use strict";
/**
 * Nafta staff link — upserts system roles (empty matrix filled from defaults JSON;
 * customized permissionsJson is preserved) then links practitioners to users.
 * Password: env / tmp credentials — no hardcoded default.
 * Existing users keep passwordHash unless --reset-password.
 */
const { scryptSync, randomBytes } = require("crypto");
const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const roleDefaults = require("./clinic-role-permissions.defaults.json");

const prisma = new PrismaClient();
const LOCAL_CRED_KEY = "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD";

function isProduction() {
  const node = (process.env.NODE_ENV || "").trim().toLowerCase();
  const era = (process.env.ERA_ENV || "").trim().toLowerCase();
  return node === "production" || era === "production";
}

function resolveCredPath() {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, "package.json"))) {
      return path.join(dir, "tmp", "era-local-credentials.md");
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.join(process.cwd(), "tmp", "era-local-credentials.md");
}

function resolveBootstrapPassword() {
  const fromEnv =
    process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD?.trim() ||
    process.env.ECOSYSTEM_DEMO_PASSWORD?.trim() ||
    process.env.STAFF_SEED_PASSWORD?.trim();
  if (fromEnv) {
    if (fromEnv.length < 12) {
      throw new Error("bootstrap password must be at least 12 characters");
    }
    return fromEnv;
  }
  if (isProduction()) {
    throw new Error(
      "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD required in production",
    );
  }
  const credPath = resolveCredPath();
  if (fs.existsSync(credPath)) {
    const m = fs
      .readFileSync(credPath, "utf8")
      .match(new RegExp(`^${LOCAL_CRED_KEY}=(.*)$`, "m"));
    if (m?.[1]?.trim()) return m[1].trim();
  }
  const generated = randomBytes(18).toString("base64url");
  fs.mkdirSync(path.dirname(credPath), { recursive: true });
  const line = `${LOCAL_CRED_KEY}=${generated}\n`;
  const existing = fs.existsSync(credPath)
    ? fs.readFileSync(credPath, "utf8")
    : "# ERA local credentials (git-ignored — do not commit)\n";
  const re = new RegExp(`^${LOCAL_CRED_KEY}=.*$`, "m");
  const next = re.test(existing)
    ? existing.replace(re, `${LOCAL_CRED_KEY}=${generated}`)
    : `${existing}${existing.endsWith("\n") ? "" : "\n"}${line}`;
  fs.writeFileSync(credPath, next, { encoding: "utf8", mode: 0o600 });
  console.info(`[era] Generated local bootstrap password → ${credPath}`);
  return generated;
}

function wantResetPassword() {
  if (!process.argv.includes("--reset-password")) return false;
  if (isProduction() && !process.argv.includes("--i-know-this-resets-prod")) {
    throw new Error(
      "In production, --reset-password also requires --i-know-this-resets-prod",
    );
  }
  return true;
}

function hash(pw) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
}

function seedOrgId() {
  const id =
    process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim() ||
    process.env.ORGANIZATION_ID?.trim() ||
    "";
  if (!id || id === "demo-org") {
    throw new Error(
      "ERA_SATELLITE_ORGANIZATION_ID required for load-nafta-staff; demo-org is forbidden",
    );
  }
  return id;
}

function isEmptyPermissionsJson(json) {
  if (!json || typeof json !== "string") return true;
  const trimmed = json.trim();
  if (!trimmed || trimmed === "[]") return true;
  try {
    const parsed = JSON.parse(trimmed);
    return !Array.isArray(parsed) || parsed.length === 0;
  } catch {
    return true;
  }
}

const SYSTEM_ROLES = [
  ["CLINIC_ADMIN", "Clinic administrator", "NONE"],
  ["RECEPTION", "Reception", "NONE"],
  ["DOCTOR", "Doctor", "DOCTOR"],
  ["NURSE", "Nurse", "NURSE"],
  ["LAB_TECH", "Lab technician", "LAB"],
  ["FLOOR", "Floor check-in", "NURSE"],
];

// practitionerCode -> {login, role}
const STAFF = [
  { code: "DR-01", login: "rena.kengerli", role: "DOCTOR" },
  { code: "DR-02", login: "kamaleddin.sahmuradov", role: "DOCTOR" },
  { code: "DR-03", login: "azade.mustafayeva", role: "DOCTOR" },
  { code: "DR-04", login: "turxan.ceferov", role: "DOCTOR" },
  { code: "DR-05", login: "salman.sadiqi", role: "DOCTOR" },
  { code: "DR-06", login: "leyla.hesimova", role: "DOCTOR" },
  { code: "DR-07", login: "rafiq.huseynov", role: "DOCTOR" },
  { code: "NR-01", login: "leyla.qasimova", role: "NURSE" },
  { code: "CS-01", login: "turane.memmedzade", role: "DOCTOR" },
];

async function ensureSystemRoles(organizationId) {
  const roles = {};
  for (const [code, name, staffKind] of SYSTEM_ROLES) {
    const perms = JSON.stringify(roleDefaults[code] || []);
    const existing = await prisma.role.findFirst({
      where: { organizationId, code },
    });
    let row;
    if (!existing) {
      row = await prisma.role.create({
        data: {
          organizationId,
          code,
          name,
          isSystem: true,
          staffKind,
          permissionsJson: perms,
        },
      });
    } else {
      row = await prisma.role.update({
        where: { id: existing.id },
        data: {
          isSystem: true,
          ...(existing.staffKind ? {} : { staffKind }),
          ...(isEmptyPermissionsJson(existing.permissionsJson)
            ? { permissionsJson: perms }
            : {}),
        },
      });
    }
    roles[code] = row.id;
  }
  return roles;
}

async function main() {
  const organizationId = seedOrgId();
  const roles = await ensureSystemRoles(organizationId);
  const resetPassword = wantResetPassword();
  let ph = null;
  function ensureHash() {
    if (!ph) ph = hash(resolveBootstrapPassword());
    return ph;
  }
  let n = 0;
  for (const s of STAFF) {
    const pr = await prisma.practitioner.findUnique({ where: { code: s.code } });
    if (!pr) {
      console.log("skip missing practitioner", s.code);
      continue;
    }
    const roleId = roles[s.role];
    if (!roleId) throw new Error(`Missing role ${s.role}`);
    const existingUser = await prisma.user.findFirst({
      where: { organizationId, login: s.login },
    });
    let u;
    if (existingUser) {
      u = await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          fullName: pr.fullName,
          roleId,
          status: "ACTIVE",
          ...(resetPassword ? { passwordHash: ensureHash() } : {}),
        },
      });
    } else {
      u = await prisma.user.create({
        data: {
          organizationId,
          login: s.login,
          email: s.login + "@nafta.local",
          fullName: pr.fullName,
          passwordHash: ensureHash(),
          roleId,
          status: "ACTIVE",
        },
      });
    }
    const kind = s.role === "NURSE" ? "NURSE" : s.role === "LAB_TECH" ? "LAB" : "DOCTOR";
    await prisma.practitioner.update({
      where: { id: pr.id },
      data: { userId: u.id, staffKind: kind },
    });
    n++;
  }

  const receptionRoleId = roles.RECEPTION;
  const existingReception = await prisma.user.findFirst({
    where: { organizationId, login: "reception" },
  });
  if (existingReception) {
    await prisma.user.update({
      where: { id: existingReception.id },
      data: {
        roleId: receptionRoleId,
        status: "ACTIVE",
        ...(resetPassword ? { passwordHash: ensureHash() } : {}),
      },
    });
  } else {
    await prisma.user.create({
      data: {
        organizationId,
        login: "reception",
        email: "reception@nafta.local",
        fullName: "Clinic Reception",
        passwordHash: ensureHash(),
        roleId: receptionRoleId,
        status: "ACTIVE",
      },
    });
  }

  console.log(
    "CLINIC STAFF OK",
    JSON.stringify({
      staffLinked: n,
      totalUsers: await prisma.user.count(),
      roles: await prisma.role.count(),
    }),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
