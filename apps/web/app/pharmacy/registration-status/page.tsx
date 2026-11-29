"use client";
import { ShieldCheck } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Check, Circle, X } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { Skeleton, StatusBadge } from "@/components/ui/feedback";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn, fmtDate } from "@/lib/utils";
import type { DocumentInfo } from "@/types/api";
import { useMyPharmacy } from "../usePharmacy";

export default function RegistrationStatus() {
  const { user } = useAuth();
  const p = useMyPharmacy();
  const docs = useQuery({ queryKey: ["my-docs"], queryFn: () => api<DocumentInfo[]>("/pharmacies/me/documents") });
  if (!p.data) return <Skeleton className="h-96" />;
  const has = (t: string) => docs.data?.some((d) => d.doc_type === t);
  const steps = [
    { label: "Registration submitted", done: true },
    { label: "Email verified", done: !!user?.email_verified },
    { label: "Drug sale licence uploaded", done: !!has("drug_sale_license") },
    { label: "Pharmacist registration uploaded", done: !!has("pharmacist_registration") },
    { label: "Administrator review", done: p.data.status === "approved", failed: ["rejected", "suspended"].includes(p.data.status) },
    { label: "Live on MediNet", done: p.data.status === "approved" },
  ];
  return (
    <>
      <PageHeader title="Registration status" actions={<StatusBadge status={p.data.status} />} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <ol className="space-y-4">{steps.map((s) => (
            <li key={s.label} className="flex items-center gap-3">
              <span className={cn("grid h-8 w-8 place-items-center rounded-full", s.failed ? "bg-danger text-white" : s.done ? "bg-brand-gradient text-white" : "bg-navy-900/5 text-navy-900/30")}>{s.failed ? <X className="h-4 w-4" /> : s.done ? <Check className="h-4 w-4" /> : <Circle className="h-3 w-3" />}</span>
              <span className={s.done ? "font-medium" : "text-navy-900/60"}>{s.label}</span>
            </li>))}</ol>
          {p.data.status_reason && <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><strong>Reviewer note:</strong> {p.data.status_reason}</div>}
          {p.data.verified_at && <p className="mt-6 text-sm text-success">Approved on {fmtDate(p.data.verified_at)}.</p>}
          {p.data.status !== "approved" && <LinkButton className="mt-6" href="/pharmacy/verification">Manage documents</LinkButton>}
        </Card>
        <Card><div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-electric-100 text-electric"><ShieldCheck className="h-8 w-8" /></div>
          <p className="mt-4 text-center text-sm text-navy-900/60">We verify every pharmacy&apos;s licence and pharmacist registration to keep MediNet trustworthy for patients.</p></Card>
      </div>
    </>
  );
}
