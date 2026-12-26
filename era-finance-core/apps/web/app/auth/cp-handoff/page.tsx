"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/** Legacy control-plane handoff retired — redirect to unified staff login / SSO. */
export default function CpHandoffRetiredPage() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const next = params.get("next");
    const target = next && next.startsWith("/") ? `/login?next=${encodeURIComponent(next)}` : "/login";
    router.replace(target);
  }, [params, router]);

  return null;
}