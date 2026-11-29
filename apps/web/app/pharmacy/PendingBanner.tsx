"use client";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useMyPharmacy } from "./usePharmacy";

export function PendingBanner() {
  const p = useMyPharmacy();
  if (!p.data || p.data.status === "approved") return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <ShieldAlert className="h-5 w-5" />
      <span>Your pharmacy is <strong>{p.data.status.replace("_", " ")}</strong>. You can prepare inventory, but customers won&apos;t see it until an administrator approves your verification.</span>
      <Link href="/pharmacy/verification" className="font-semibold underline">Upload documents</Link>
    </div>
  );
}
