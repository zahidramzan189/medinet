"use client";
import { useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { Batch, InventoryItem } from "@/types/api";

const today = () => new Date().toISOString().slice(0, 10);
export const batchSchema = z.object({
  batch_number: z.string().min(1, "Required").max(80), manufacture_date: z.string().optional(),
  expiry_date: z.string().refine((d) => d > today(), "Expiry must be in the future"),
  quantity: z.coerce.number().int().positive("Must be > 0"), cost_price: z.coerce.number().positive().optional().or(z.literal("").transform(() => undefined)), supplier: z.string().max(200).optional(),
}).refine((d) => !d.manufacture_date || d.manufacture_date < d.expiry_date, { path: ["manufacture_date"], message: "Must be before expiry" });
export type BatchForm = z.infer<typeof batchSchema>;
export const cleanBatch = (b: BatchForm) => ({ ...b, manufacture_date: b.manufacture_date || null, cost_price: b.cost_price || null, supplier: b.supplier || null });

export function BatchFields({ f }: { f: UseFormReturn<BatchForm> }) {
  const e = f.formState.errors;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input label="Batch number" {...f.register("batch_number")} error={e.batch_number?.message} />
      <Input label="Quantity (units)" type="number" min={1} {...f.register("quantity")} error={e.quantity?.message} />
      <Input label="Manufacture date" type="date" {...f.register("manufacture_date")} error={e.manufacture_date?.message} />
      <Input label="Expiry date" type="date" {...f.register("expiry_date")} error={e.expiry_date?.message} />
      <Input label="Cost price per unit (Rs, optional)" type="number" step="0.01" {...f.register("cost_price")} />
      <Input label="Supplier (optional)" {...f.register("supplier")} />
    </div>
  );
}

export function AddBatchForm({ inventoryId, onDone }: { inventoryId: number; onDone: (i: InventoryItem) => void }) {
  const toast = useToast();
  const f = useForm<BatchForm>({ resolver: zodResolver(batchSchema) });
  const submit = f.handleSubmit(async (v) => {
    try { const r = await api<InventoryItem>(`/inventory/${inventoryId}/batches`, { method: "POST", body: cleanBatch(v) }); toast.success("Batch received and stock updated"); f.reset(); onDone(r); } catch (e) { toast.error(e); }
  });
  return <form onSubmit={submit} className="space-y-4" noValidate><BatchFields f={f} /><Button type="submit" loading={f.formState.isSubmitting}>Receive batch</Button></form>;
}

const REASONS = [["purchase_received", "Purchase received (+)"], ["sale", "Walk-in sale (−)"], ["damaged", "Damaged / broken (−)"], ["customer_return", "Customer return (+)"], ["expired_removal", "Expired removal (−)"], ["manual_adjustment", "Stock count correction (±)"]];

export function AdjustForm({ item, batches, onDone }: { item: InventoryItem; batches: Batch[]; onDone: (i: InventoryItem) => void }) {
  const toast = useToast();
  const live = batches.filter((b) => !b.is_expired || b.quantity > 0);
  const [batchId, setBatchId] = useState(String(live[0]?.id ?? ""));
  const [reason, setReason] = useState("sale");
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const sign = ["purchase_received", "customer_return"].includes(reason) ? 1 : reason === "manual_adjustment" ? 0 : -1;
  const [dir, setDir] = useState<1 | -1>(-1);
  const change = (sign === 0 ? dir : sign) * qty;
  const submit = async () => {
    if (!batchId || !qty) return;
    if (reason === "manual_adjustment" && !note.trim()) { toast.error("Explain the correction in the note"); return; }
    setBusy(true);
    try { const r = await api<InventoryItem>(`/inventory/${item.id}/adjust`, { method: "POST", body: { batch_id: Number(batchId), change, reason, note: note || null } }); toast.success(`Stock ${change > 0 ? "increased" : "reduced"} by ${Math.abs(change)}`); setNote(""); onDone(r); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  if (!live.length) return <p className="text-sm text-navy-900/60">Add a batch first.</p>;
  return (
    <div className="space-y-4">
      <Select label="Batch" value={batchId} onChange={(e) => setBatchId(e.target.value)} options={live.map((b) => ({ value: b.id, label: `${b.batch_number} · ${b.quantity} units · exp ${b.expiry_date}${b.is_expired ? " (expired)" : ""}` }))} />
      <Select label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={REASONS.map(([value, label]) => ({ value, label }))} />
      <div className="flex items-end gap-3">
        {sign === 0 && <Select label="Direction" value={String(dir)} onChange={(e) => setDir(Number(e.target.value) as 1 | -1)} options={[{ value: "1", label: "Add" }, { value: "-1", label: "Remove" }]} />}
        <Input label="Units" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, +e.target.value || 1))} />
      </div>
      <Textarea label={reason === "manual_adjustment" ? "Note (required)" : "Note (optional)"} className="min-h-[70px]" value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="text-sm text-navy-900/60">Change: <strong className={change > 0 ? "text-success" : "text-danger"}>{change > 0 ? "+" : ""}{change}</strong> units. Every change is recorded in the stock ledger with your name.</p>
      <Button onClick={submit} loading={busy}>Apply adjustment</Button>
    </div>
  );
}
