import "reflect-metadata";
import { PATH_METADATA, METHOD_METADATA } from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common/enums/request-method.enum";
import type { DiscoveryService, MetadataScanner } from "@nestjs/core";
import { IS_PUBLIC_KEY } from "../../auth/constants";
import {
  SERVICE_AUTH_EXCEPTION_KEY,
  SERVICE_AUTH_EXEMPT_KEY,
  SERVICE_AUTH_KEY,
} from "./service-auth.constants";
import type { ServiceAuthPolicy } from "./service-auth-policy";

export type DiscoveredRoute = {
  controller: string;
  path: string;
  httpMethod: RequestMethod;
  handlerPolicy?: ServiceAuthPolicy;
  classPolicy?: ServiceAuthPolicy;
  policy?: ServiceAuthPolicy;
  serviceAuthException?: string;
  serviceAuthExempt: boolean;
  handlerPublic: boolean;
  classPublic: boolean;
};

export function discoverHttpRoutes(
  discovery: DiscoveryService,
  scanner: MetadataScanner,
): DiscoveredRoute[] {
  const routes: DiscoveredRoute[] = [];
  for (const wrapper of discovery.getControllers()) {
    const { instance, metatype } = wrapper;
    if (!instance || !metatype) continue;
    const classPublic = Reflect.getMetadata(IS_PUBLIC_KEY, metatype) === true;
    const classPolicy = Reflect.getMetadata(SERVICE_AUTH_KEY, metatype) as
      | ServiceAuthPolicy
      | undefined;
    const classException = Reflect.getMetadata(SERVICE_AUTH_EXCEPTION_KEY, metatype) as
      | string
      | undefined;
    const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
    for (const name of scanner.getAllMethodNames(proto)) {
      const handler = proto[name];
      if (typeof handler !== "function") continue;
      const routePath = Reflect.getMetadata(PATH_METADATA, handler);
      if (routePath === undefined) continue;
      const httpMethod: RequestMethod | undefined = Reflect.getMetadata(
        METHOD_METADATA,
        handler,
      );
      if (httpMethod === undefined) continue;
      const controllerPath = Reflect.getMetadata(PATH_METADATA, metatype) ?? "";
      const full = `/${[controllerPath, routePath].filter(Boolean).join("/")}`.replace(
        /\/+/g,
        "/",
      );
      const handlerPublic = Reflect.getMetadata(IS_PUBLIC_KEY, handler) === true;
      const handlerPolicy = Reflect.getMetadata(SERVICE_AUTH_KEY, handler) as
        | ServiceAuthPolicy
        | undefined;
      const handlerException = Reflect.getMetadata(
        SERVICE_AUTH_EXCEPTION_KEY,
        handler,
      ) as string | undefined;
      const exempt = Reflect.getMetadata(SERVICE_AUTH_EXEMPT_KEY, handler) === true;
      const policy = handlerPolicy ?? classPolicy;
      routes.push({
        controller: metatype.name,
        path: full,
        httpMethod,
        handlerPolicy,
        classPolicy,
        policy,
        serviceAuthException: handlerException ?? classException,
        serviceAuthExempt: exempt,
        handlerPublic,
        classPublic,
      });
    }
  }
  return routes;
}

export function httpMethodName(method: RequestMethod): string {
  return RequestMethod[method] ?? "GET";
}

/** Service routes that must be protected, excluding documented exemptions. */
export function serviceRoutesRequiringAuth(routes: DiscoveredRoute[]): DiscoveredRoute[] {
  return routes.filter((r) => {
    if (r.serviceAuthExempt) return false;
    if (r.serviceAuthException) return false;
    if (!r.policy) return false;
    if (r.handlerPublic && !r.handlerPolicy && !r.classPolicy) return false;
    return true;
  });
}

/** S2S-looking paths without policy or documented exception. */
export function internalPathsMissingAuth(routes: DiscoveredRoute[]): DiscoveredRoute[] {
  return routes.filter((r) => {
    if (r.serviceAuthExempt) return false;
    if (r.serviceAuthException) return false;
    const s2s =
      r.path.includes("/internal/") ||
      r.path.startsWith("/api/v1/satellite-events") ||
      r.path.startsWith("/platform/reference-data/");
    if (!s2s) return false;
    if (r.serviceAuthExempt) return false;
    if (r.handlerPublic && r.serviceAuthExempt) return false;
    return !r.policy;
  });
}