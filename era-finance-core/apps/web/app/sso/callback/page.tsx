"use client";

import { Suspense } from "react";
import { SsoCallbackPage } from "@era/satellite-kit/ui";

export default function FinanceSsoCallbackPage() {
  return (
    <Suspense fallback={null}>
      <SsoCallbackPage />
    </Suspense>
  );
}