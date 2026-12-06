"use strict";
/**
 * Hotel staff loader — password from env / tmp credentials (no hardcoded default).
 * Existing users keep passwordHash unless --reset-password.
 */
const { scryptSync, randomBytes } = require("crypto");
const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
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

const STAFF = [
 // reception
 { login:"xatire.elesgerova", fullName:"Xatirə Ələsgərova", role:"Manager",      dept:"Reception", title:"Rəhbər" },
 { login:"rehman.sirinov",    fullName:"Rəhman Şirinov",    role:"Manager",      dept:"Reception", title:"Nəzarətçi" },
 { login:"cenane.ibazade",    fullName:"Cənanə İbazadə",    role:"Manager",      dept:"Sales",     title:"Satış üzrə menecer" },
 { login:"afet.veliyeva",     fullName:"Afət Vəliyeva",     role:"Receptionist", dept:"Reception", title:"Qeydiyyatçı" },
 { login:"fuad.aslanov",      fullName:"Fuad Aslanov",      role:"Receptionist", dept:"Reception", title:"Qeydiyyatçı" },
 { login:"rufet.rzazade",     fullName:"Rüfət Rzazadə",     role:"Receptionist", dept:"Reception", title:"Qeydiyyatçı" },
 { login:"sexavet.emirov",    fullName:"Səxavət Əmirov",    role:"Receptionist", dept:"Reception", title:"Qeydiyyatçı" },
 { login:"polad.pasayev",     fullName:"Polad Paşayev",     role:"Receptionist", dept:"Reception", title:"Qeydiyyatçı" },
 // F&B (POS inside hotel-pms)
 { login:"anar.meherremov",   fullName:"Anar Məhərrəmov",   role:"Manager",      dept:"F&B", title:"İaşə üzrə menecer" },
 { login:"mursel.nebiyev",    fullName:"Mürsəl Nəbiyev",    role:"Manager",      dept:"F&B", title:"Restoran və bar nəzarətçisi" },
 { login:"resad.memmedov",    fullName:"Rəşad Məmmədov",    role:"Receptionist", dept:"F&B", title:"Baş ofisiant" },
];

async function main(){
  const roles=await prisma.role.findMany();
  const roleId=Object.fromEntries(roles.map(r=>[r.code,r.id]));
  const resetPassword = wantResetPassword();
  let ph = null;
  function ensureHash() {
    if (!ph) ph = hash(resolveBootstrapPassword());
    return ph;
  }
  let n=0;
  for(const s of STAFF){
    const existing = await prisma.user.findUnique({ where: { login: s.login } });
    if (existing) {
      await prisma.user.update({
        where: { login: s.login },
        data: {
          fullName: s.fullName,
          roleId: roleId[s.role],
          department: s.dept,
          status: "ACTIVE",
          ...(resetPassword ? { passwordHash: ensureHash() } : {}),
        },
      });
    } else {
      await prisma.user.create({
        data: {
          login: s.login,
          email: s.login + "@nafta.local",
          fullName: s.fullName,
          passwordHash: ensureHash(),
          roleId: roleId[s.role],
          department: s.dept,
        },
      });
    }
    n++;
  }
  console.log("HOTEL STAFF OK", JSON.stringify({seeded:n, totalUsers:await prisma.user.count()}));
}
main().catch(e=>{console.error("ERR",e);process.exit(1);}).finally(()=>prisma.$disconnect());
