import { Suspense } from "react";
import Link from "next/link";
import { AuthShell } from "../AuthShell";
import { LoginForm } from "../LoginForm";

export const metadata = { title: "Sign in" };

export default function Login() {
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to search, reserve and manage your pharmacy.">
      <Suspense><LoginForm /></Suspense>
      <p className="mt-8 text-center text-sm text-navy-900/60">New to MediNet? <Link href="/register" className="font-semibold text-electric">Create an account</Link> · <Link href="/register/pharmacy" className="font-semibold text-electric">Register a pharmacy</Link></p>
    </AuthShell>
  );
}
