import { isPlatformSuperAdminEdge } from "@/lib/auth/platform-super-admin-edge";

/** POST …/package-apply — platform super-admin, not a clinic permission. */
export function canRecalculateCourse(user: {
  email?: string | null;
  login?: string | null;
} | null | undefined): boolean {
  if (!user) return false;
  const login = user.login?.trim() ?? "";
  if (!login && !user.email?.trim()) return false;
  return isPlatformSuperAdminEdge({ email: user.email, login });
}
