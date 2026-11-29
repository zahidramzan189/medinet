"use client";
import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";
import { AuthShell } from "../AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";

const schema = z.object({ email: z.string().email("Enter a valid email") });

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const toast = useToast();
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const submit = f.handleSubmit(async (v) => { try { await api("/auth/forgot-password", { method: "POST", body: v }); setSent(true); } catch (e) { toast.error(e); } });
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a secure link valid for one hour.">
      {sent ? (
        <div className="card p-6 text-center"><MailCheck className="mx-auto h-10 w-10 text-electric" /><p className="mt-3 font-semibold">Check your inbox</p>
          <p className="mt-1 text-sm text-navy-900/60">If an account exists for that email, a reset link is on its way.</p></div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <Input label="Email" type="email" autoComplete="email" {...f.register("email")} error={f.formState.errors.email?.message} />
          <Button type="submit" size="lg" className="w-full" loading={f.formState.isSubmitting}>Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link href="/login" className="font-semibold text-electric">Back to sign in</Link></p>
    </AuthShell>
  );
}
