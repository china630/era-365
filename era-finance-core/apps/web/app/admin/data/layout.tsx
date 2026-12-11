"use client";

import { SuperAdminDataGate } from "../../../components/admin/data-gate";
import { SuperAdminDataHubNav } from "../../../components/admin/data-hub-nav";

export default function SuperAdminDataLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SuperAdminDataGate>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <SuperAdminDataHubNav />
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </SuperAdminDataGate>
  );
}
