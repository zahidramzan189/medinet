import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { AuthShell } from "../AuthShell";
import { LoginForm } from "../LoginForm";

export const metadata = { title: "Administrator sign in" };

export default function AdminLogin() {
  return (
    <AuthShell title="Administrator sign in" subtitle="Restricted area. All access is audited." art="/assets/illustrations/analytics.svg" artAlt="Analytics illustration">
      <div className="mb-6 flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-3 text-sm text-white"><ShieldCheck className="h-4 w-4 text-cyan-glow" />Only Super Administrator accounts can sign in here.</div>
      <Suspense><LoginForm expectedRole="admin" /></Suspense>
    </AuthShell>
  );
}
