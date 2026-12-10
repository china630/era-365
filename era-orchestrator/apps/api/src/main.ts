import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";

loadEnv({ path: resolve(__dirname, "../../.env") });
loadEnv({ path: resolve(__dirname, "../../../.env") });

import "reflect-metadata";
if (typeof (BigInt.prototype as { toJSON?: () => string }).toJSON !== "function") {
  Object.defineProperty(BigInt.prototype, "toJSON", {
    value: function toJSON(this: bigint): string {
      return this.toString();
    },
    writable: true,
    configurable: true,
  });
}
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { bootManagedSecrets } from "@era/satellite-kit/secrets/store";

async function bootstrap() {
  await bootManagedSecrets();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  // Traefik sits one hop in front of the API (docker-compose traefik → orchestrator).
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
  app.set(
    "trust proxy",
    Number.isFinite(trustProxyHops) && trustProxyHops >= 0
      ? trustProxyHops
      : 1,
  );
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  const port = Number(process.env.PORT ?? 4100);
  await app.listen(port, "0.0.0.0");
  console.log(`ERA 365 Orchestrator API listening on :${port}`);
}

bootstrap().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "";
  if (message.includes("[managed-secrets]")) {
    console.error(message);
    process.exit(1);
  }
  throw err;
});
