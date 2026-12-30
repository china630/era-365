/** Guest slip routes: no ops shell or side navigation (shell skipped via FnbOpsShell bare path). */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen bg-white text-[#2C3E50]">{children}</main>;
}