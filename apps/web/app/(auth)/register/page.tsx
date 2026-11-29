"use client";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AuthShell } from "../AuthShell";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, PasswordInput } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useState } from "react";
import { FormAlert, RegistrationSuccess, registrationError, rememberRegistration } from "@/features/account/RegisterOutcome";
import type { RegisterResult } from "@/types/api";
import { passwordSchema } from "../schemas";

const schema = z.object({
  full_name: z.string().min(2, "Enter your full name"), email: z.string().email("Enter a valid email"),
  phone: z.string().regex(/^\+?[0-9\- ]{7,20}$/, "Enter a valid phone").or(z.literal("")),
  password: passwordSchema, confirm: z.string(), terms: z.literal(true, { errorMap: () => ({ message: "Please accept the terms" }) }),
}).refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords do not match" });

export default function Register() {
  const toast = useToast();
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { phone: "" } });
  const [done, setDone] = useState<RegisterResult | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const submit = f.handleSubmit(async ({ confirm: _c, terms: _t, ...v }) => {
    setServerError(null);
    try {
      const r = await api<RegisterResult>("/auth/register/customer", { method: "POST", body: { ...v, phone: v.phone || null } });
      rememberRegistration(r);
      setDone(r);
      toast.success("Account created");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      const msg = registrationError(e, (field, message) => f.setError(field as keyof z.infer<typeof schema>, { message }));
      setServerError(msg);
      toast.error(new Error(msg));
    }
  });
  if (done) return <AuthShell title="Check your email" subtitle="Your MediNet account is ready."><RegistrationSuccess result={done} /></AuthShell>;
  return (
    <AuthShell title="Create your account" subtitle="Find medicines at verified pharmacies near you.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {serverError && <FormAlert message={serverError} />}
        <Input label="Full name" autoComplete="name" {...f.register("full_name")} error={f.formState.errors.full_name?.message} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Email" type="email" autoComplete="email" {...f.register("email")} error={f.formState.errors.email?.message} />
          <Input label="Phone (optional)" autoComplete="tel" placeholder="+92 300 1234567" {...f.register("phone")} error={f.formState.errors.phone?.message} />
        </div>
        <PasswordInput autoComplete="new-password" hint="10+ characters with upper, lower case and a number" {...f.register("password")} error={f.formState.errors.password?.message} />
        <PasswordInput label="Confirm password" autoComplete="new-password" {...f.register("confirm")} error={f.formState.errors.confirm?.message} />
        <Checkbox label={<>I agree to the <Link href="/terms" className="text-electric underline">terms</Link> and <Link href="/privacy" className="text-electric underline">privacy policy</Link></>} {...f.register("terms")} />
        {f.formState.errors.terms && <p className="text-xs text-danger">{f.formState.errors.terms.message}</p>}
        <Button type="submit" size="lg" className="w-full" loading={f.formState.isSubmitting}>Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-navy-900/60">Already registered? <Link href="/login" className="font-semibold text-electric">Sign in</Link></p>
    </AuthShell>
  );
}
