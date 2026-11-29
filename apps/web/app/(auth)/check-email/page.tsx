"use client";
import { useEffect, useState } from "react";
import { AuthShell } from "../AuthShell";
import { EmailStatusPanel, LAST_REG_KEY, type LastRegistration } from "@/features/account/EmailStatusPanel";
import { useAuth } from "@/lib/auth";

export default function CheckEmail() {
  const { user } = useAuth();
  const [reg, setReg] = useState<LastRegistration | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { try { const s = sessionStorage.getItem(LAST_REG_KEY); if (s) setReg(JSON.parse(s)); } catch { /* ignore */ } setReady(true); }, []);
  const pharmacy = reg?.role === "pharmacist";
  return (
    <AuthShell title="Check your email" subtitle={pharmacy ? "Verify your email, then sign in to upload your licence documents for approval." : "One last step before you can reserve medicines."}>
      {ready && <EmailStatusPanel email={reg?.email ?? user?.email} sent={reg ? reg.email_sent : null} notice={reg?.notice} devUrl={reg?.dev_verify_url} signedIn={!!user} />}
    </AuthShell>
  );
}
