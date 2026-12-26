"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/** Legacy control-plane handoff retired — redirect to unified staff login / SSO. */
export default function CpHandoffRetiredPage() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const next = params.get("next");
    const safeNext =
      next && next.startsWith("/") && !next.startsWith("//") ? next : null;
    const target = safeNext
      ? `/login?next=${encodeURIComponent(safeNext)}`
      : "/login";
    router.replace(target);
  }, [params, router]);

  return null;
}