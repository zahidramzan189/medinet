"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, MailCheck, MailWarning, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { EmailStatus } from "@/types/api";

export const LAST_REG_KEY = "medinet.lastRegistration";
export type LastRegistration = { email: string; email_sent: boolean; notice: string; dev_verify_url: string | null; role: string };

/** Honest result of a verification email: sent, failed, or (dev only) a clickable link when SMTP is not set up. */
export function EmailStatusPanel({ email, sent, notice, devUrl, signedIn }: { email?: string; sent: boolean | null; notice?: string; devUrl?: string | null; signedIn: boolean }) {
  const toast = useToast();
  const [state, setState] = useState({ sent, notice, devUrl });
  const [addr, setAddr] = useState(email || "");
  const [busy, setBusy] = useState(false);

  async function resend() {
    setBusy(true);
    try {
      const r = signedIn
        ? await api<EmailStatus>("/auth/resend-verification", { method: "POST" })
        : await api<EmailStatus>("/auth/resend-verification/public", { method: "POST", body: { email: addr } });
      setState({ sent: r.email_sent, notice: r.message, devUrl: r.dev_verify_url });
      if (r.email_sent) toast.success(r.message); else toast.info(r.message);
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }

  const ok = state.sent === true;
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-4">
        <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${ok ? "bg-emerald-50 text-emerald-600" : state.sent === false ? "bg-amber-50 text-amber-600" : "bg-electric/10 text-electric"}`}>
          {ok ? <MailCheck className="h-6 w-6" /> : <MailWarning className="h-6 w-6" />}
        </div>
        <div>
          <p className="font-semibold">{ok ? "Verification email sent" : state.sent === false ? "Email not delivered" : "Verify your email address"}</p>
          <p className="mt-1 text-sm text-navy-900/65">
            {ok ? <>We sent a link to <b>{email || addr}</b>. It can take a minute — also check Spam and Promotions.</> : state.notice || "Request a verification link below."}
          </p>
        </div>
      </div>

      {state.devUrl && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm">
          <p className="font-semibold text-amber-900">Development mode — SMTP is not configured</p>
          <p className="mt-1 text-amber-900/80">No real email was sent. Click below to verify now, or configure Gmail SMTP in <code>apps/api/.env</code> (see README).</p>
          <a href={state.devUrl} className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700"><CheckCircle2 className="h-4 w-4" />Verify my email now<ExternalLink className="h-3.5 w-3.5" /></a>
        </div>
      )}

      {!signedIn && <Input label="Email address" type="email" value={addr} onChange={(e) => setAddr(e.target.value)} autoComplete="email" />}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={resend} loading={busy} disabled={!signedIn && !addr.includes("@")}><RefreshCw className="h-4 w-4" />Resend verification email</Button>
        {!signedIn && <Link href="/login" className="text-sm font-semibold text-electric">Go to sign in →</Link>}
      </div>
    </div>
  );
}
