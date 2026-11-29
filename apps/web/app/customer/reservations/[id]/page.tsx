"use client";
import { use, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileUp, MapPin, Navigation, Star } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { Badge, ErrorState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { Textarea } from "@/components/ui/form";
import { ConfirmDialog, Modal } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { ReservationProgress, Timeline } from "@/features/reservations/components";
import { api } from "@/lib/api";
import { directionsUrl, fmtDateTime, pkr } from "@/lib/utils";
import type { Reservation } from "@/types/api";

export default function ReservationDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const [cancel, setCancel] = useState(false);
  const [review, setReview] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const q = useQuery({ queryKey: ["reservation", id], queryFn: () => api<Reservation>(`/reservations/${id}`), refetchInterval: 30_000 });
  if (q.error) return <ErrorState error={q.error} retry={q.refetch} />;
  if (!q.data) return <Skeleton className="h-96" />;
  const r = q.data;
  const open = ["pending", "confirmed", "ready_for_collection"].includes(r.status);

  const upload = async (f: File) => {
    const fd = new FormData(); fd.append("file", f);
    try { await api(`/reservations/${r.id}/prescription`, { method: "POST", body: fd }); toast.success("Prescription uploaded"); q.refetch(); } catch (e) { toast.error(e); }
  };
  return (
    <>
      <PageHeader title={`Reservation ${r.code}`} subtitle={`Created ${fmtDateTime(r.created_at)}`} actions={<>
        <LinkButton variant="secondary" href={`/customer/reservations/${r.id}/track`}>Track</LinkButton>
        {open && <Button variant="danger" onClick={() => setCancel(true)}>Cancel</Button>}
        {r.status === "collected" && <Button onClick={() => setReview(true)}><Star className="h-4 w-4" />Rate pharmacy</Button>}
      </>} />
      <Card className="mb-6"><ReservationProgress r={r} /></Card>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card title="Items">
            <table className="table-base"><thead><tr><th>Medicine</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead>
              <tbody>{r.items.map((i) => <tr key={i.id}><td>{i.medicine_name}</td><td>{i.quantity}</td><td>{pkr(i.unit_price)}</td><td>{pkr(i.unit_price * i.quantity)}</td></tr>)}</tbody></table>
            <p className="mt-3 text-right font-display text-xl font-bold">{pkr(r.total_amount)}</p>
          </Card>
          {r.requires_prescription && (
            <Card title="Prescription">
              <div className="flex flex-wrap items-center gap-3">
                {r.prescription_verified_at ? <Badge tone="green">Verified by pharmacist</Badge> : r.prescription_uploaded ? <Badge tone="amber">Uploaded — awaiting pharmacist</Badge> : <Badge tone="red">Required</Badge>}
                {open && <><input ref={file} type="file" accept="application/pdf,image/png,image/jpeg" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                  <Button variant="secondary" size="sm" onClick={() => file.current?.click()}><FileUp className="h-4 w-4" />{r.prescription_uploaded ? "Replace" : "Upload"} (PDF/JPG/PNG, max 10 MB)</Button></>}
              </div>
            </Card>
          )}
          {r.pharmacist_note && <Card title="Pharmacist note"><p className="text-sm">{r.pharmacist_note}</p></Card>}
        </div>
        <div className="space-y-6">
          <Card title="Pharmacy">
            <Link href={`/customer/pharmacies/${r.pharmacy.id}`} className="font-semibold hover:text-electric">{r.pharmacy.name}</Link>
            <p className="mt-1 flex gap-1 text-sm text-navy-900/60"><MapPin className="h-4 w-4 shrink-0" />{r.pharmacy.address_line}, {r.pharmacy.city}</p>
            <p className="mt-1 text-sm">{r.pharmacy.phone}</p>
            <a href={directionsUrl(r.pharmacy.latitude, r.pharmacy.longitude)} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-electric"><Navigation className="h-4 w-4" />Directions</a>
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-navy-900/60">Status</dt><dd><StatusBadge status={r.status} /></dd></div>
              <div className="flex justify-between"><dt className="text-navy-900/60">Fulfilment</dt><dd className="capitalize">{r.fulfilment}</dd></div>
              {open && <div className="flex justify-between"><dt className="text-navy-900/60">Hold expires</dt><dd>{fmtDateTime(r.expires_at)}</dd></div>}
            </dl>
          </Card>
          <Card title="History"><Timeline r={r} /></Card>
        </div>
      </div>
      <ConfirmDialog open={cancel} onClose={() => setCancel(false)} tone="danger" title="Cancel reservation?" body="Any held units will be released to other customers." confirmLabel="Cancel reservation"
        onConfirm={async () => { try { await api(`/reservations/${r.id}/actions`, { method: "POST", body: { action: "cancel" } }); toast.success("Reservation cancelled"); setCancel(false); q.refetch(); } catch (e) { toast.error(e); } }} />
      <Modal open={review} onClose={() => setReview(false)} title="Rate this pharmacy">
        <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => setRating(n)} aria-label={`${n} stars`}><Star className={`h-8 w-8 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-navy-900/20"}`} /></button>)}</div>
        <Textarea className="mt-4" placeholder="Share your experience (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
        <Button className="mt-4 w-full" onClick={async () => { try { await api("/users/me/reviews", { method: "POST", body: { reservation_id: r.id, rating, comment: comment || null } }); toast.success("Thanks for your review"); setReview(false); } catch (e) { toast.error(e); } }}>Submit review</Button>
      </Modal>
    </>
  );
}
