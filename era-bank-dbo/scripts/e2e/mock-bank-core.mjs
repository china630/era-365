/**
 * Minimal bank-core stub for local DBO browser/login lab (OTP verify only).
 */
import http from "node:http";

const port = Number(process.env.MOCK_BANK_CORE_PORT ?? 4309);
const token = process.env.BANK_CORE_SERVICE_TOKEN?.trim(); // managed-secrets-env:allow local e2e mock only

const server = http.createServer((req, res) => {
  if (token) {
    const auth = req.headers.authorization ?? "";
    if (auth !== `Bearer ${token}`) {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }
  }
  const path = (req.url ?? "").split("?")[0];
  if (req.method === "POST" && path.endsWith("/auth/otp/request")) {
    res.writeHead(202, { "content-type": "application/json" });
    res.end(JSON.stringify({ sent: true }));
    return;
  }
  if (req.method === "POST" && path.endsWith("/auth/otp/verify")) {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        customerJwt: "e2e-mock-customer-jwt",
        customerId: process.env.E2E_DBO_CUSTOMER_ID ?? "e2e-retail-customer",
        globalPersonId: "e2e-person",
      }),
    );
    return;
  }
  if (req.method === "GET" && path.includes("/accounts")) {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ items: [{ id: "acct-e2e", availableBalanceMinor: "0" }] }));
    return;
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "not found", path }));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`mock bank-core http://127.0.0.1:${port}`);
});