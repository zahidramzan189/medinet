"use client";
import { use } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Heart, Info, ShieldAlert } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/data";
import { Badge, ErrorState, Skeleton } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { OfferRow } from "@/features/search/ResultCard";
import { api } from "@/lib/api";
import { medicineImage, pkr } from "@/lib/utils";
import type { Medicine, Offer } from "@/types/api";

type Alt = { id: number; match: string; note?: string; medicine: Medicine | null; pharmacies_in_stock: number };

export default function MedicineDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const m = useQuery({ queryKey: ["medicine", id], queryFn: () => api<Medicine>(`/medicines/${id}`) });
  const offers = useQuery({ queryKey: ["availability", id], queryFn: () => api<Offer[]>(`/medicines/${id}/availability`, { query: { sort: "price" } }) });
  const alts = useQuery({ queryKey: ["alternatives", id], queryFn: () => api<{ same_formulation: Alt[]; related: Alt[]; disclaimer: string }>(`/medicines/${id}/alternatives`) });
  if (m.error) return <ErrorState error={m.error} retry={m.refetch} />;
  if (!m.data) return <Skeleton className="h-96" />;
  const med = m.data;
  const fav = async () => { try { await api("/users/me/favorites", { method: "POST", body: { medicine_id: med.id } }); toast.success("Saved to favorites"); } catch (e) { toast.error(e); } };
  return (
    <div className="space-y-6">
      <div className="card grid gap-8 p-6 md:grid-cols-[320px_1fr]">
        <div>
          <Image src={med.image_url || medicineImage(med.dosage_form)} alt={`Illustrative ${med.dosage_form} image`} width={400} height={300} className="w-full rounded-2xl" />
          {med.image_is_illustrative && <p className="mt-2 flex items-center gap-1 text-xs text-navy-900/50"><Info className="h-3.5 w-3.5" />Illustrative image — not a photo of this exact product.</p>}
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {med.category && <Badge tone="blue">{med.category.name}</Badge>}
            {med.requires_prescription && <Badge tone="red"><ShieldAlert className="h-3 w-3" />Prescription only</Badge>}
            {med.is_verified && <Badge tone="green">Verified catalog entry</Badge>}
          </div>
          <h1 className="mt-3 text-3xl font-bold">{med.brand_name} {med.strength}</h1>
          <p className="mt-1 text-lg text-navy-900/60">{med.generic_name}</p>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            {[["Dosage form", med.dosage_form], ["Strength", med.strength], ["Pack size", med.pack_size || "—"], ["Manufacturer", med.manufacturer.name],
              ["DRAP reg. no.", med.drap_registration_no || "—"], ["Reference price", pkr(med.reference_price)]].map(([k, v]) => (
              <div key={k}><dt className="text-navy-900/50">{k}</dt><dd className="font-semibold capitalize">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-4 text-sm"><span className="text-navy-900/50">Active ingredients: </span>{med.ingredients.map((i) => i.name + (i.amount ? ` ${i.amount}` : "")).join(", ")}</div>
          {med.description && <p className="mt-4 text-sm text-navy-900/70">{med.description}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            <LinkButton href={`/customer/compare?medicine=${med.id}`}>Compare prices</LinkButton>
            <LinkButton variant="secondary" href={`/customer/availability?medicine=${med.id}`}>Availability map</LinkButton>
            <Button variant="secondary" onClick={fav}><Heart className="h-4 w-4" />Save</Button>
          </div>
        </div>
      </div>
      <Card title={`Available at ${offers.data?.length ?? "…"} verified pharmacies`}>
        {offers.isLoading ? <Skeleton className="h-32" /> : offers.data?.length ? <div className="space-y-2">{offers.data.map((o) => <OfferRow key={o.inventory_id} offer={o} medicineId={med.id} />)}</div>
          : <p className="text-sm text-navy-900/60">No verified pharmacy currently reports this medicine in stock.</p>}
      </Card>
      <Card title="Products with the same active ingredient">
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{alts.data?.disclaimer || "Only a pharmacist can confirm whether a substitution is appropriate."}</p>
        {alts.data && alts.data.same_formulation.length + alts.data.related.length === 0 && <p className="text-sm text-navy-900/60">No other verified products share these ingredients.</p>}
        <ul className="grid gap-3 md:grid-cols-2">
          {[...(alts.data?.same_formulation || []), ...(alts.data?.related || [])].map((a) => a.medicine && (
            <li key={a.id} className="rounded-xl border border-navy-900/5 p-4">
              <Link href={`/customer/medicines/${a.id}`} className="font-semibold hover:text-electric">{a.medicine.brand_name} {a.medicine.strength}</Link>
              <p className="text-xs text-navy-900/60">{a.medicine.manufacturer.name} · {a.medicine.dosage_form} · in stock at {a.pharmacies_in_stock}</p>
              <Badge tone={a.match === "same_formulation" ? "green" : "gray"} className="mt-2">{a.match === "same_formulation" ? "Same ingredient, strength & form" : "Different strength or form"}</Badge>
              {a.note && <p className="mt-1 text-xs text-navy-900/50">{a.note}</p>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
