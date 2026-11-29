"use client";
import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, Clock, MapPin, ShieldAlert } from "lucide-react";
import { Badge, SampleBadge, StatusBadge } from "@/components/ui/feedback";
import { LinkButton } from "@/components/ui/button";
import { km, medicineImage, pkr, timeAgo } from "@/lib/utils";
import type { Offer, SearchResult } from "@/types/api";

export function OfferRow({ offer, medicineId }: { offer: Offer; medicineId: number }) {
  const p = offer.pharmacy;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-navy-900/5 bg-ice-50/50 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/customer/pharmacies/${p.id}`} className="font-semibold hover:text-electric">{p.name}</Link>
          {p.status === "approved" && <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600"><BadgeCheck className="h-3.5 w-3.5" />Verified</span>}
          {p.is_sample_data && <SampleBadge />}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-navy-900/60">
          <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{p.address_line}, {p.city}{offer.distance_km != null && ` · ${km(offer.distance_km)}`}</span>
          <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />Stock updated {timeAgo(offer.last_stock_update_at)}</span>
        </p>
      </div>
      <div className="flex items-center gap-4">
        <div className="text-right"><p className="font-display text-lg font-bold">{pkr(offer.price)}</p><StatusBadge status={offer.stock_status} /></div>
        {offer.available_quantity > 0 && <LinkButton size="sm" href={`/customer/reserve?inventory=${offer.inventory_id}&pharmacy=${p.id}&medicine=${medicineId}`}>Reserve</LinkButton>}
      </div>
    </div>
  );
}

export function ResultCard({ r }: { r: SearchResult }) {
  const m = r.medicine;
  return (
    <article className="card overflow-hidden">
      <div className="flex flex-col gap-5 p-5 sm:flex-row">
        <Link href={`/customer/medicines/${m.id}`} className="shrink-0">
          <Image src={m.image_url || medicineImage(m.dosage_form)} alt={`Illustrative ${m.dosage_form} image`} width={140} height={105} className="rounded-xl" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/customer/medicines/${m.id}`} className="font-display text-xl font-bold hover:text-electric">{m.brand_name} {m.strength}</Link>
            {m.requires_prescription && <Badge tone="red"><ShieldAlert className="h-3 w-3" />Prescription required</Badge>}
            <Badge tone="blue">{r.match_reason}</Badge>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
            <div><dt className="text-navy-900/50">Generic</dt><dd className="font-medium">{m.generic_name}</dd></div>
            <div><dt className="text-navy-900/50">Form</dt><dd className="font-medium capitalize">{m.dosage_form}</dd></div>
            <div><dt className="text-navy-900/50">Manufacturer</dt><dd className="font-medium">{m.manufacturer.name}</dd></div>
            <div><dt className="text-navy-900/50">From</dt><dd className="font-medium">{pkr(r.min_price)}</dd></div>
          </dl>
          <p className="mt-2 text-sm text-navy-900/60">{r.pharmacies_in_stock ? `${r.pharmacies_in_stock} verified pharmacies have it in stock` : "Not currently in stock at any verified pharmacy matching your filters"}</p>
        </div>
      </div>
      {r.offers.length > 0 && (
        <div className="space-y-2 border-t border-navy-900/5 bg-white p-4">
          {r.offers.slice(0, 3).map((o) => <OfferRow key={o.inventory_id} offer={o} medicineId={m.id} />)}
          {r.offers.length > 3 && <Link href={`/customer/compare?medicine=${m.id}`} className="block pt-1 text-center text-sm font-semibold text-electric hover:underline">Compare all {r.offers.length} pharmacies →</Link>}
        </div>
      )}
    </article>
  );
}
