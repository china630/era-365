/**
 * Minimal HS256 SignJWT/jwtVerify for integration tests (real kit session/refresh code paths).
 * Avoids loading jose ESM inside Jest.
 */
const crypto = require("node:crypto");

function base64urlJson(value) {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function signHs256(payload, secretUtf8) {
  const header = base64urlJson({ alg: "HS256", typ: "JWT" });
  const body = base64urlJson(payload);
  const data = `${header}.${body}`;
  const sig = crypto.createHmac("sha256", secretUtf8).update(data).digest("base64url");
  return `${data}.${sig}`;
}

class SignJWT {
  constructor(payload = {}) {
    this._payload = { ...payload };
    this._subject = undefined;
    this._jti = undefined;
    this._iat = undefined;
    this._exp = undefined;
  }

  setProtectedHeader() {
    return this;
  }

  setSubject(sub) {
    this._subject = sub;
    return this;
  }

  setJti(jti) {
    this._jti = jti;
    return this;
  }

  setIssuedAt() {
    this._iat = Math.floor(Date.now() / 1000);
    return this;
  }

  setExpirationTime(exp) {
    const now = Math.floor(Date.now() / 1000);
    if (typeof exp === "string") {
      const m = exp.match(/^(\d+)([hd])$/);
      if (m) {
        const n = Number(m[1]);
        const unit = m[2] === "h" ? 3600 : 86400;
        this._exp = now + n * unit;
      }
    } else if (typeof exp === "number") {
      this._exp = exp;
    }
    return this;
  }

  async sign(key) {
    const secret = Buffer.from(key).toString("utf8");
    const payload = { ...this._payload };
    if (this._subject) payload.sub = this._subject;
    if (this._jti) payload.jti = this._jti;
    if (this._iat != null) payload.iat = this._iat;
    if (this._exp != null) payload.exp = this._exp;
    return signHs256(payload, secret);
  }
}

async function jwtVerify(token, key) {
  const secret = Buffer.from(key).toString("utf8");
  const parts = String(token).split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid JWT");
  }
  const [h, p, sig] = parts;
  const data = `${h}.${p}`;
  const expected = crypto.createHmac("sha256", secret).update(data).digest("base64url");
  if (sig !== expected) {
    throw new Error("Invalid signature");
  }
  const payload = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === "number" && payload.exp < now) {
    const err = new Error("JWT expired");
    err.code = "ERR_JWT_EXPIRED";
    throw err;
  }
  const protectedHeader = JSON.parse(Buffer.from(h, "base64url").toString("utf8"));
  return { payload, protectedHeader };
}

module.exports = {
  SignJWT,
  jwtVerify,
  compactDecrypt: async () => {
    throw new Error("jose stub: compactDecrypt not implemented");
  },
  decodeJwt: (token) => {
    const parts = String(token).split(".");
    if (parts.length < 2) throw new Error("Invalid JWT");
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  },
};