"use strict";
/**
 * Finance staff loader — password from env / tmp credentials (no hardcoded hash).
 * Existing users keep passwordHash unless --reset-password.
 */
const { createCipheriv, createHash, randomBytes } = require("crypto");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcrypt");
const { PrismaClient } = require("@erafinance/database");
const { Pool } = require("pg");
const { PrismaPg } = require("@prisma/adapter-pg");

const ORG = "b07d5fc5-9544-467e-9ca1-22f99cc407c6";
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

function resolveKey(name){const raw=(process.env[name]||"").trim();if(raw){const b=Buffer.from(raw,"base64");if(b.length>=32)return createHash("sha256").update(b).digest();return createHash("sha256").update(raw).digest();}const fb=process.env.JWT_SECRET||process.env.ERA_JWT_SECRET; // managed-secrets-env:allow operator env, not the prod processif(!fb)throw new Error("PII_ENCRYPTION_KEY or ERA_JWT_SECRET required");return createHash("sha256").update(name+":"+fb).digest();}
function encryptText(v){const key=resolveKey("PII_ENCRYPTION_KEY");const iv=randomBytes(12);const c=createCipheriv("aes-256-gcm",key,iv);const ct=Buffer.concat([c.update(v,"utf8"),c.final()]);return ["v1",iv.toString("base64url"),ct.toString("base64url"),c.getAuthTag().toString("base64url")].join(".");}

const USERS = [
 { email:"kamil.mammadov@nafta.local", first:"Kamil", last:"Məmmədov", role:"ADMIN" },
 { email:"ahmed.ahmadov@nafta.local",  first:"Əhməd", last:"Əhmədov", role:"ACCOUNTANT" },
 { email:"tofiq.mammadli@nafta.local", first:"Tofiq", last:"Məmmədli", role:"ACCOUNTANT" },
];

async function main(){
  const pool=new Pool({connectionString:process.env.DATABASE_URL});
  const p=new PrismaClient({adapter:new PrismaPg(pool)});
  try{
    const resetPassword = wantResetPassword();
    let hash = null;
    async function ensureHash() {
      if (!hash) hash = await bcrypt.hash(resolveBootstrapPassword(), 10);
      return hash;
    }
    let created=0, mem=0;
    for(const u of USERS){
      const full=`${u.first} ${u.last}`.trim();
      const existing = await p.user.findUnique({ where: { email: u.email } });
      let user;
      if (existing) {
        user = await p.user.update({
          where: { email: u.email },
          data: {
            firstNameCipher: encryptText(u.first),
            lastNameCipher: encryptText(u.last),
            fullNameCipher: encryptText(full),
            ...(resetPassword ? { passwordHash: await ensureHash() } : {}),
          },
        });
      } else {
        user = await p.user.create({
          data: {
            email: u.email,
            passwordHash: await ensureHash(),
            locale: "AZ",
            isSuperAdmin: false,
            firstNameCipher: encryptText(u.first),
            lastNameCipher: encryptText(u.last),
            fullNameCipher: encryptText(full),
          },
        });
      }
      created++;
      await p.organizationMembership.upsert({
        where:{userId_organizationId:{userId:user.id,organizationId:ORG}},
        create:{userId:user.id,organizationId:ORG,role:u.role},
        update:{role:u.role,deletedAt:null},
      });
      mem++;
    }
    console.log("FINANCE LOGINS OK",JSON.stringify({usersUpserted:created,membershipsUpserted:mem,totalUsers:await p.user.count(),naftaMemberships:await p.organizationMembership.count({where:{organizationId:ORG}})}));
  }catch(e){console.error("ERR",e);process.exit(1);}
  finally{await p.$disconnect();await pool.end();}
}
main();
