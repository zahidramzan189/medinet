"use client";
import { use, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, PackageCheck, ShieldCheck, Truck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { ErrorState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { ReservationProgress } from "@/features/reservations/components";
import { api, tokenStore, fileUrl } from "@/lib/api";
import { pkr } from "@/lib/utils";
import type { Reservation } from "@/types/api";

type Action = "confirm" | "reject" | "ready" | "collect" | "cancel" | "verify_prescription";
const COPY: Record<Action, { title: string; body: string; label: string; tone?: "danger"; note?: boolean | "required" }> = {
  confirm: { title: "Confirm reservation?", body: "The requested units will be held for the customer until the hold expires.", label: "Confirm & hold stock" },
  reject: { title: "Reject reservation?", body: "Tell the customer why (e.g. stock damaged, prescription needed).", label: "Reject", tone: "danger", note: "required" },
  ready: { title: "Mark ready for collection?", body: "The customer will be notified to come and collect.", label: "Mark ready" },
  collect: { title: "Hand over and mark collected?", body: "Units are deducted from stock (first-expiry-first-out) and recorded in the ledger.", label: "Mark collected" },
  cancel: { title: "Cancel this reservation?", body: "Held stock is released.", label: "Cancel reservation", tone: "danger", note: "required" },
  verify_prescription: { title: "Verify prescription?", body: "Confirm you have checked a valid prescription for every prescription-only item.", label: "I have verified it", note: true },
};

export default function Process({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const qc = useQueryClient();
  const [act, setAct] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [courier, setCourier] = useState("");
  const q = useQuery({ queryKey: ["reservation", id], queryFn: () => api<Reservation>(`/reservations/${id}`) });
  const couriers = useQuery({ queryKey: ["couriers"], enabled: q.data?.fulfilment === "delivery", queryFn: () => api<{ id: number; full_name: string }[]>("/deliveries/couriers") });
  if (q.error) return <ErrorState error={q.error} />;
  if (!q.data) return <Skeleton className="h-96" />;
  const r = q.data;
  const run = async (note?: string) => {
    if (!act) return;
    setBusy(true);
    try { const res = await api<Reservation>(`/reservations/${r.id}/actions`, { method: "POST", body: { action: act, note } }); qc.setQueryData(["reservation", id], res); toast.success(`Reservation ${res.status.replace(/_/g, " ")}`); setAct(null); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const viewRx = async () => {
    const res = await fetch(fileUrl(`/reservations/${r.id}/prescription`), { headers: { Authorization: `Bearer ${tokenStore.get()}` }, credentials: "include" });
    if (!res.ok) { toast.error("Could not open prescription"); return; }
    window.open(URL.createObjectURL(await res.blob()), "_blank", "noopener");
  };
  const dispatch = async () => {
    try { await api("/deliveries", { method: "POST", body: { reservation_id: r.id, courier_id: Number(courier) } }); toast.success("Courier assigned"); } catch (e) { toast.error(e); }
  };
  const needsRx = r.requires_prescription && !r.prescription_verified_at;
  return (
    <>
      <PageHeader title={`Process ${r.code}`} subtitle={`${r.customer_name} · ${pkr(r.total_amount)}`} actions={<StatusBadge status={r.status} />} />
      <Card className="mb-6"><ReservationProgress r={r} /></Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Checklist">
          <ul className="space-y-3 text-sm">
            {r.items.map((i) => <li key={i.id} className="flex justify-between rounded-xl bg-ice-50 p-3"><span>{i.medicine_name}</span><strong>× {i.quantity}</strong></li>)}
          </ul>
          {r.requires_prescription && (
            <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-900">
              <p className="font-semibold">Prescription-only item(s)</p>
              <p className="mt-1">{r.prescription_verified_at ? "Prescription verified." : r.prescription_uploaded ? "Customer uploaded a prescription — review it, and check the original at hand-over." : "No upload yet — check the original prescription at the counter."}</p>
              <div className="mt-3 flex gap-2">
                {r.prescription_uploaded && <Button size="sm" variant="secondary" onClick={viewRx}><FileText className="h-4 w-4" />View upload</Button>}
                {needsRx && <Button size="sm" onClick={() => setAct("verify_prescription")}><ShieldCheck className="h-4 w-4" />Verify</Button>}
              </div>
            </div>
          )}
        </Card>
        <Card title="Actions">
          <div className="grid gap-3 sm:grid-cols-2">
            {r.status === "pending" && <><Button onClick={() => setAct("confirm")}><CheckCircle2 className="h-4 w-4" />Accept & hold</Button><Button variant="danger" onClick={() => setAct("reject")}><XCircle className="h-4 w-4" />Reject</Button></>}
            {r.status === "confirmed" && <Button onClick={() => setAct("ready")}><PackageCheck className="h-4 w-4" />Mark ready</Button>}
            {r.status === "ready_for_collection" && <Button variant="success" disabled={needsRx} onClick={() => setAct("collect")}><PackageCheck className="h-4 w-4" />Mark collected</Button>}
            {["confirmed", "ready_for_collection"].includes(r.status) && <Button variant="secondary" onClick={() => setAct("cancel")}>Cancel</Button>}
          </div>
          {needsRx && r.status === "ready_for_collection" && <p className="mt-3 text-xs text-danger">Verify the prescription before hand-over.</p>}
          {!["pending", "confirmed", "ready_for_collection"].includes(r.status) && <p className="text-sm text-navy-900/60">This reservation is closed.</p>}
          {r.fulfilment === "delivery" && r.status === "ready_for_collection" && (
            <div className="mt-6 border-t border-navy-900/5 pt-4">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Truck className="h-4 w-4" />Dispatch to courier</p>
              <div className="flex gap-2"><Select aria-label="Courier" placeholder="Choose courier" value={courier} onChange={(e) => setCourier(e.target.value)} options={(couriers.data || []).map((c) => ({ value: c.id, label: c.full_name }))} />
                <Button disabled={!courier || needsRx} onClick={dispatch}>Assign</Button></div>
            </div>
          )}
        </Card>
      </div>
      {act && <ConfirmDialog open onClose={() => setAct(null)} onConfirm={run} loading={busy} title={COPY[act].title} body={COPY[act].body} confirmLabel={COPY[act].label} tone={COPY[act].tone} withNote={COPY[act].note} />}
    </>
  );
}
