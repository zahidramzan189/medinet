"use client";
import { Suspense, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Minus, Plus, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { EmptyState, ErrorState, SampleBadge, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { medicineImage, pkr, timeAgo } from "@/lib/utils";
import type { InventoryItem, Pharmacy, Reservation } from "@/types/api";

function Reserve() {
  const params = useSearchParams();
  const invId = Number(params.get("inventory"));
  const phId = params.get("pharmacy");
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [fulfilment, setFulfilment] = useState<"pickup" | "delivery">("pickup");
  const [address, setAddress] = useState(user?.profile?.address_line || "");
  const [busy, setBusy] = useState(false);
  const ph = useQuery({ queryKey: ["pharmacy", phId], enabled: !!phId, queryFn: () => api<Pharmacy>(`/pharmacies/${phId}`) });
  const inv = useQuery({ queryKey: ["pharmacy-inv", phId, ""], enabled: !!phId, queryFn: () => api<InventoryItem[]>(`/pharmacies/${phId}/inventory`) });
  const item = inv.data?.find((i) => i.id === invId);

  if (!phId || !invId) return <EmptyState title="Choose a medicine first" body="Start from search results to reserve." />;
  if (ph.error || inv.error) return <ErrorState error={ph.error || inv.error} />;
  if (!ph.data || !inv.data) return <Skeleton className="h-96" />;
  if (!item) return <EmptyState title="This item is no longer listed" />;
  const max = Math.min(item.available_quantity, 100);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await api<Reservation>("/reservations", { method: "POST", body: { pharmacy_id: ph.data.id, items: [{ inventory_id: item.id, quantity: qty }], fulfilment, delivery_address: fulfilment === "delivery" ? address : null, customer_note: note || null } });
      toast.success(`Reservation ${r.code} sent to ${ph.data.name}`);
      router.push(`/customer/reservations/${r.id}`);
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Reserve medicine" subtitle="The pharmacy confirms availability and holds the units for you." />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="flex gap-5">
            <Image src={medicineImage(item.medicine.dosage_form)} alt="" width={140} height={105} className="rounded-xl" />
            <div>
              <h2 className="text-xl font-bold">{item.medicine.brand_name} {item.medicine.strength}</h2>
              <p className="text-sm text-navy-900/60">{item.medicine.generic_name} · {item.medicine.manufacturer.name}</p>
              <div className="mt-2 flex items-center gap-2"><StatusBadge status={item.stock_status} /><span className="text-xs text-navy-900/50">{item.available_quantity} available · updated {timeAgo(item.last_stock_update_at)}</span></div>
            </div>
          </div>
          {item.medicine.requires_prescription && <div className="mt-5 flex gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800"><ShieldAlert className="h-5 w-5 shrink-0" />Prescription-only medicine. You can upload your prescription after reserving; the pharmacist must verify it before handing over.</div>}
          <div className="mt-6">
            <p className="mb-2 text-sm font-medium">Quantity</p>
            <div className="inline-flex items-center rounded-xl border border-navy-900/10 bg-white">
              <button className="p-3" aria-label="Decrease" onClick={() => setQty((q) => Math.max(1, q - 1))}><Minus className="h-4 w-4" /></button>
              <input aria-label="Quantity" className="w-16 text-center font-semibold outline-none" type="number" min={1} max={max} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(max, +e.target.value || 1)))} />
              <button className="p-3" aria-label="Increase" onClick={() => setQty((q) => Math.min(max, q + 1))}><Plus className="h-4 w-4" /></button>
            </div>
          </div>
          <fieldset className="mt-6">
            <legend className="mb-2 text-sm font-medium">Fulfilment</legend>
            <div className="flex gap-3">
              {(["pickup", "delivery"] as const).map((f) => (
                <label key={f} className={`flex-1 cursor-pointer rounded-xl border p-4 text-sm ${fulfilment === f ? "border-electric bg-electric-100/40" : "border-navy-900/10"} ${f === "delivery" && !ph.data.offers_delivery ? "pointer-events-none opacity-40" : ""}`}>
                  <input type="radio" name="fulfilment" className="sr-only" checked={fulfilment === f} onChange={() => setFulfilment(f)} disabled={f === "delivery" && !ph.data.offers_delivery} />
                  <p className="font-semibold capitalize">{f === "pickup" ? "Collect in store" : "Home delivery"}</p>
                  <p className="text-navy-900/60">{f === "pickup" ? ph.data.address_line : ph.data.offers_delivery ? "Delivered by MediNet courier" : "Not offered by this pharmacy"}</p>
                </label>
              ))}
            </div>
            {fulfilment === "delivery" && <Textarea className="mt-3 min-h-[70px]" label="Delivery address" value={address} onChange={(e) => setAddress(e.target.value)} />}
          </fieldset>
          <Textarea className="mt-6" label="Note to pharmacist (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
        </Card>
        <Card title="Summary" className="h-fit">
          <p className="flex items-center gap-2 font-semibold">{ph.data.name}{ph.data.is_sample_data && <SampleBadge />}</p>
          <p className="text-sm text-navy-900/60">{ph.data.address_line}, {ph.data.city}</p>
          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between"><dt>Unit price</dt><dd>{pkr(item.price)}</dd></div>
            <div className="flex justify-between"><dt>Quantity</dt><dd>{qty}</dd></div>
            <div className="flex justify-between border-t border-navy-900/5 pt-2 text-base font-bold"><dt>Estimated total</dt><dd>{pkr(item.price * qty)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-navy-900/50">Pay at the pharmacy. The final price is confirmed by the pharmacist.</p>
          {!user?.email_verified && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Verify your email before reserving.</p>}
          <Button className="mt-5 w-full" size="lg" loading={busy} disabled={!user?.email_verified || (fulfilment === "delivery" && !address.trim())} onClick={submit}>Submit reservation</Button>
        </Card>
      </div>
    </>
  );
}
export default function ReservePage() { return <Suspense><Reserve /></Suspense>; }
