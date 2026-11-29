"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, PasswordInput } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { ROLE_HOME, useAuth } from "@/lib/auth";
import type { Role } from "@/types/api";

const schema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password"), remember: z.boolean() });

export function LoginForm({ expectedRole }: { expectedRole?: Role }) {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { remember: false, email: params.get("email") ?? "" } });
  const [error, setError] = useState<string | null>(null);
  const registered = params.get("registered") === "1";
  const submit = f.handleSubmit(async (v) => {
    setError(null);
    try {
      const u = await login(v.email, v.password, v.remember, expectedRole);
      const next = params.get("next");
      router.replace(next && next.startsWith(ROLE_HOME[u.role]) ? next : !u.profile_completed && u.role === "customer" ? "/profile-setup" : ROLE_HOME[u.role]);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Couldn't reach the MediNet server. Check that the API is running and try again.";
      setError(msg); toast.error(new Error(msg));
    }
  });
  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {registered && !error && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /><p><b>Your account was created.</b> Sign in to continue.</p>
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><p>{error}</p>
        </div>
      )}
      <Input label="Email" type="email" autoComplete="email" icon={<Mail className="h-4 w-4" />} {...f.register("email")} error={f.formState.errors.email?.message} />
      <PasswordInput autoComplete="current-password" {...f.register("password")} error={f.formState.errors.password?.message} />
      <div className="flex items-center justify-between">
        <Checkbox label="Remember me for 30 days" {...f.register("remember")} />
        <Link href="/forgot-password" className="text-sm font-semibold text-electric hover:underline">Forgot password?</Link>
      </div>
      <Button type="submit" className="w-full" size="lg" loading={f.formState.isSubmitting}>Sign in</Button>
    </form>
  );
}
