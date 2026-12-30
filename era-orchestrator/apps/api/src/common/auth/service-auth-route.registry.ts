import "reflect-metadata";
import { PATH_METADATA, METHOD_METADATA } from "@nestjs/common/constants";
import type { Type } from "@nestjs/common";
import { IS_PUBLIC_KEY } from "../../auth/constants";
import {
  SERVICE_AUTH_EXCEPTION_KEY,
  SERVICE_AUTH_KEY,
} from "./service-auth.constants";
import type { ServiceAuthPolicy } from "./service-auth-policy";

export type DiscoveredHttpRoute = {
  controller: string;
  method: string;
  path: string;
  isPublic: boolean;
  serviceAuth?: ServiceAuthPolicy;
  serviceAuthException?: string;
};

export function discoverControllerRoutes(controller: Type<unknown>): DiscoveredHttpRoute[] {
  const basePath = Reflect.getMetadata(PATH_METADATA, controller) ?? "";
  const prototype = controller.prototype as Record<string, unknown>;
  const routes: DiscoveredHttpRoute[] = [];
  const classPublic = Reflect.getMetadata(IS_PUBLIC_KEY, controller) === true;
  const classServiceAuth = Reflect.getMetadata(SERVICE_AUTH_KEY, controller) as
    | ServiceAuthPolicy
    | undefined;
  const classException = Reflect.getMetadata(SERVICE_AUTH_EXCEPTION_KEY, controller) as
    | string
    | undefined;

  for (const key of Object.getOwnPropertyNames(prototype)) {
    if (key === "constructor") continue;
    const handler = prototype[key];
    if (typeof handler !== "function") continue;
    const routePath = Reflect.getMetadata(PATH_METADATA, handler);
    if (routePath === undefined) continue;
    const httpMethod = Reflect.getMetadata(METHOD_METADATA, handler);
    if (httpMethod === undefined) continue;
    const handlerPublic =
      Reflect.getMetadata(IS_PUBLIC_KEY, handler) === true || classPublic;
    const serviceAuth =
      (Reflect.getMetadata(SERVICE_AUTH_KEY, handler) as ServiceAuthPolicy | undefined) ??
      classServiceAuth;
    const serviceAuthException =
      (Reflect.getMetadata(SERVICE_AUTH_EXCEPTION_KEY, handler) as string | undefined) ??
      classException;
    const segment = String(routePath);
    const fullPath = `/${[basePath, segment].filter(Boolean).join("/")}`.replace(
      /\/+/g,
      "/",
    );
    routes.push({
      controller: controller.name,
      method: String(httpMethod),
      path: fullPath,
      isPublic: handlerPublic,
      serviceAuth,
      serviceAuthException,
    });
  }
  return routes;
}