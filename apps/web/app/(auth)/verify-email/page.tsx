"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { AuthShell } from "../AuthShell";
import { Spinner } from "@/components/ui/feedback";
import { EmailStatusPanel } from "@/features/account/EmailStatusPanel";
import { api } from "@/lib/api";
import { ROLE_HOME, useAuth } from "@/lib/auth";

function Body() {
  const token = useSearchParams().get("token");
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState<"idle" | "verifying" | "done" | "error">(token ? "verifying" : "idle");
  const [err, setErr] = useState("");
  const ran = useRef(false);
  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    api("/auth/verify-email", { method: "POST", body: { token } })
      .then(() => { setState("done"); refreshUser().catch(() => undefined); })
      .catch((e) => { setErr(e.message); setState("error"); });
  }, [token, refreshUser]);

  if (state === "verifying") return <Spinner label="Verifying your email" />;
  if (state === "done") return (
    <div className="p-2 text-center">
      <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
      <p className="mt-4 text-xl font-semibold">Email verified</p>
      <p className="mt-1 text-sm text-navy-900/60">Your account is now active.</p>
      <Link href={user ? ROLE_HOME[user.role] : "/login"} className="btn-primary mt-6 inline-flex">{user ? "Go to dashboard" : "Sign in"} →</Link>
    </div>
  );
  if (user?.email_verified) return (
    <div className="p-2 text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-success" /><p className="mt-3 font-semibold">Your email is already verified.</p>
      <Link href={ROLE_HOME[user.role]} className="mt-4 inline-block font-semibold text-electric">Continue →</Link></div>
  );
  return (
    <div className="space-y-4">
      {state === "error" && <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><XCircle className="h-5 w-5 shrink-0" />{err || "This link is invalid or has expired."} Request a new one below.</div>}
      <EmailStatusPanel email={user?.email} sent={null} signedIn={!!user} />
    </div>
  );
}

export default function VerifyEmail() {
  return <AuthShell title="Verify your email" subtitle="Verification protects your account and unlocks reservations."><Suspense><Body /></Suspense></AuthShell>;
}
