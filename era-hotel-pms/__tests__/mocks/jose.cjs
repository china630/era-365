/** CJS stand-in. The real `jose` package is ESM-only and Jest cannot load it. */
class SignJWT {
  setProtectedHeader() {
    return this;
  }
  setSubject() {
    return this;
  }
  setIssuedAt() {
    return this;
  }
  setExpirationTime() {
    return this;
  }
  async sign() {
    return "ew-bridge-integration-token";
  }
}

async function jwtVerify(token) {
  if (token === "ew-bridge-integration-token") {
    return {
      payload: {
        purpose: "elektraweb-bridge",
        organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        elektrawebHotelId: 42,
        role: "bridge",
        login: "bridge",
        sub: "bridge-s2s",
      },
    };
  }
  throw new Error("invalid token");
}

module.exports = { SignJWT, jwtVerify };
