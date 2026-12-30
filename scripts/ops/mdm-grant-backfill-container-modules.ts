/**
 * Prod layout: bundle under /app; @prisma/client in /app/node_modules; pg only under satellite-kit.
 */
import { createRequire } from "node:module";
import Module from "node:module";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { register } from "node:module";

const CONTAINER_KIT_PKG = "/packages/satellite-kit/package.json";

function thisModuleFilename(): string {
  if (typeof __filename !== "undefined") return __filename;
  throw new Error("installBackfillContainerModuleLayout must run from the CJS backfill bundle");
}

function defaultKitPackageJson(): string {
  if (existsSync(CONTAINER_KIT_PKG)) return CONTAINER_KIT_PKG;
  return resolve(dirname(thisModuleFilename()), "../../../../packages/satellite-kit/package.json");
}

function loadPgExports(kitPackageJson: string): { pgPath: string; exports: unknown } {
  const kitRequire = createRequire(kitPackageJson);
  const parentRequire = createRequire(thisModuleFilename());
  try {
    const pgPath = parentRequire.resolve("pg");
    return { pgPath, exports: parentRequire(pgPath) };
  } catch {
    const pgPath = kitRequire.resolve("pg");
    return { pgPath, exports: kitRequire("pg") };
  }
}

let installed = false;

export function installBackfillContainerModuleLayout(
  kitPackageJson: string = process.env.ERA_BACKFILL_KIT_PACKAGE_JSON?.trim() ||
    defaultKitPackageJson(),
): void {
  if (installed) return;
  installed = true;

  process.env.ERA_BACKFILL_KIT_PACKAGE_JSON = kitPackageJson;

  const { pgPath, exports: pgExports } = loadPgExports(kitPackageJson);
  require.cache[pgPath] = {
    id: pgPath,
    filename: pgPath,
    loaded: true,
    exports: pgExports,
    children: [],
    paths: [],
  } as NodeModule;

  const moduleWithResolve = Module as unknown as {
    _resolveFilename: (
      request: string,
      parent: NodeModule | null,
      isMain: boolean,
      options?: unknown,
    ) => string;
  };
  const origResolve = moduleWithResolve._resolveFilename;
  const kitRequire = createRequire(kitPackageJson);

  moduleWithResolve._resolveFilename = function resolveFilename(request, parent, isMain, options) {
    if (request === "pg") {
      try {
        return origResolve.call(this, request, parent, isMain, options);
      } catch {
        return kitRequire.resolve("pg");
      }
    }
    return origResolve.call(this, request, parent, isMain, options);
  };

  const hookSource = `export async function resolve(specifier, context, nextResolve) {
  if (specifier !== "pg") return nextResolve(specifier, context);
  try {
    return await nextResolve(specifier, context);
  } catch {
    const { createRequire } = await import("node:module");
    const { pathToFileURL } = await import("node:url");
    const kitRequire = createRequire(${JSON.stringify(kitPackageJson)});
    const url = pathToFileURL(kitRequire.resolve("pg")).href;
    return { url, shortCircuit: true, format: "commonjs" };
  }
}`;
  register(
    `data:text/javascript,${encodeURIComponent(hookSource)}`,
    pathToFileURL(thisModuleFilename()).href,
  );
}