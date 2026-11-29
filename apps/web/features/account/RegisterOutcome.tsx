"use client";
import Link from "next/link";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { ApiError } from "@/lib/api";
import type { RegisterResult } from "@/types/api";
import { EmailStatusPanel, LAST_REG_KEY } from "./EmailStatusPanel";

/** Remember the outcome so /check-email can show it after a reload. */
export function rememberRegistration(r: RegisterResult) {
  try { sessionStorage.setItem(LAST_REG_KEY, JSON.stringify({ email: r.email, email_sent: r.email_sent, notice: r.email_notice, dev_verify_url: r.dev_verify_url, role: r.role })); } catch { /* ignore */ }
}

/** Turn a failed registration into a clear message, and point at the field the server objected to. */
export function registrationError(err: unknown, setFieldError: (field: string, message: string) => void): string {
  if (!(err instanceof ApiError)) return "Couldn't reach the MediNet server. Check that the API is running and try again.";
  err.errors?.forEach((x) => setFieldError(x.field, x.message));
  if (err.status === 409) {
    const d = err.message.toLowerCase();
    if (d.includes("email")) setFieldError("email", "This email is already registered. Sign in instead, or use another email.");
    if (d.includes("phone")) setFieldError("phone", "This phone number is already registered.");
    if (d.includes("licen")) setFieldError("license_number", "This licence number is already registered.");
    return `${err.message}. If this is you, sign in instead.`;
  }
  if (err.status === 429) return "Too many attempts. Wait a minute and try again.";
  if (err.status === 422) return "Some details aren't valid. Check the highlighted fields.";
  return err.message || "Registration failed. Please try again.";
}

export function FormAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-semibold">Account not created</p><p className="mt-0.5">{message}</p></div>
    </div>
  );
}

/** Shown in place of the form once the account exists — impossible to miss. */
export function RegistrationSuccess({ result }: { result: RegisterResult }) {
  const pharmacy = result.role === "pharmacist";
  return (
    <div className="space-y-6">
      <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        <div>
          <p className="font-semibold">Account created for {result.email}</p>
          <p className="mt-0.5">{pharmacy ? "Verify your email, then sign in and upload your licence documents so our team can approve your pharmacy." : "Verify your email, then sign in to search and reserve medicines."}</p>
        </div>
      </div>
      <EmailStatusPanel email={result.email} sent={result.email_sent} notice={result.email_notice} devUrl={result.dev_verify_url} signedIn={false} />
      <Link href={`/login?registered=1&email=${encodeURIComponent(result.email)}`} className="btn-primary w-full">Sign in to your account</Link>
    </div>
  );
}
