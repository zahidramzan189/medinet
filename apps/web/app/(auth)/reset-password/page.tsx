"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AuthShell } from "../AuthShell";
import { passwordSchema } from "../schemas";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";

const schema = z.object({ new_password: passwordSchema, confirm: z.string() }).refine((d) => d.new_password === d.confirm, { path: ["confirm"], message: "Passwords do not match" });

function Form() {
  const token = useSearchParams().get("token") || "";
  const router = useRouter();
  const toast = useToast();
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const submit = f.handleSubmit(async (v) => {
    try { await api("/auth/reset-password", { method: "POST", body: { token, new_password: v.new_password } }); toast.success("Password updated — please sign in."); router.push("/login"); } catch (e) { toast.error(e); }
  });
  if (!token) return <p className="text-sm text-danger">This reset link is missing its token. Request a new one.</p>;
  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <PasswordInput label="New password" autoComplete="new-password" {...f.register("new_password")} error={f.formState.errors.new_password?.message} />
      <PasswordInput label="Confirm password" autoComplete="new-password" {...f.register("confirm")} error={f.formState.errors.confirm?.message} />
      <Button type="submit" size="lg" className="w-full" loading={f.formState.isSubmitting}>Set new password</Button>
    </form>
  );
}

export default function ResetPassword() {
  return <AuthShell title="Choose a new password" subtitle="All other sessions will be signed out."><Suspense><Form /></Suspense></AuthShell>;
}
