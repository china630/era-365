'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { mrzScanButtonState, type MrzScanButton } from '@/lib/mrz/scan-access';

/** Permission + org setting + paid module. Fail closed when the status call fails. */
export function useMrzScanAccess(): MrzScanButton {
  const { can, isPlatformSuperAdmin } = useAuth();
  const hasPermission = can(PERMISSIONS.GUESTS_MRZ);
  const maySee = isPlatformSuperAdmin || hasPermission;
  const [status, setStatus] = useState<{ enabled: boolean; moduleActive: boolean } | null>(null);

  useEffect(() => {
    if (!maySee) return;
    let cancelled = false;
    void fetch('/api/hotel/mrz-scan-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { enabled?: unknown; moduleActive?: unknown } | null) => {
        if (cancelled) return;
        setStatus({
          enabled: data?.enabled === true,
          moduleActive: data?.moduleActive === true,
        });
      })
      .catch(() => {
        if (!cancelled) setStatus({ enabled: false, moduleActive: false });
      });
    return () => {
      cancelled = true;
    };
  }, [maySee]);

  return mrzScanButtonState({
    isPlatformSuperAdmin,
    hasPermission,
    settingEnabled: maySee ? (status ? status.enabled : null) : false,
    moduleActive: maySee ? (status ? status.moduleActive : null) : false,
  });
}
