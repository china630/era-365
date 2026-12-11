import { cookies, headers } from "next/headers";
import { getAgencySession, type AgencyRequestReaders } from "@/lib/auth/agency-session";
import { getSatelliteSession } from "@/lib/auth/session";

/**
 * App Router only. Nest must not import this module: it is the sole `next/headers`
 * adapter for staff and agency session reads.
 */
export async function nextRequestReaders(): Promise<AgencyRequestReaders> {
  return {
    cookies: await cookies(),
    headers: await headers(),
  };
}

export async function getSatelliteSessionFromNext() {
  return getSatelliteSession(await nextRequestReaders());
}

export async function getAgencySessionFromNext() {
  return getAgencySession(await nextRequestReaders());
}
