"use client";
import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { Badge } from "@/components/ui/feedback";
import { Checkbox, Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { BatchFields, batchSchema, cleanBatch, type BatchForm } from "@/features/inventory/forms";
import { api } from "@/lib/api";
import { medicineImage, pkr } from "@/lib/utils";
import type { InventoryItem, Medicine, Page } from "@/types/api";

export default function AddMedicine() {
  const router = useRouter();
  const toast = useToast();
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<Medicine | null>(null);
  const [price, setPrice] = useState("");
  const [threshold, setThreshold] = useState("10");
  const [publish, setPublish] = useState(true);
  const cat = useQuery({ queryKey: ["catalog", term], enabled: term.length > 1, queryFn: () => api<Page<Medicine>>("/medicines", { query: { q: term, page_size: 10 } }) });
  const f = useForm<BatchForm>({ resolver: zodResolver(batchSchema) });
  const submit = f.handleSubmit(async (b) => {
    if (!picked) { toast.error("Choose a medicine from the catalog"); return; }
    if (!(+price > 0)) { toast.error("Enter a selling price"); return; }
    try {
      const r = await api<InventoryItem>("/inventory", { method: "POST", body: { medicine_id: picked.id, price: +price, low_stock_threshold: +threshold || 0, is_published: publish, initial_batch: cleanBatch(b) } });
      toast.success("Medicine added to inventory"); router.push(`/pharmacy/inventory/${r.id}`);
    } catch (e) { toast.error(e); }
  });
  return (
    <>
      <PageHeader title="Add medicine" subtitle="Pharmacies stock items from MediNet's verified catalog — this keeps search results medically accurate." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card title="1 · Choose from catalog">
          <Input icon={<Search className="h-4 w-4" />} placeholder="Brand or generic name…" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search catalog" />
          <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto">
            {cat.data?.items.map((m) => (
              <li key={m.id}><button onClick={() => { setPicked(m); setPrice(m.reference_price ? String(m.reference_price) : ""); }}
                className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${picked?.id === m.id ? "border-electric bg-electric-100/40" : "border-navy-900/5 hover:bg-ice-50"}`}>
                <Image src={medicineImage(m.dosage_form)} alt="" width={56} height={42} className="rounded-lg" />
                <span className="flex-1"><span className="block font-semibold">{m.brand_name} {m.strength}</span><span className="text-xs text-navy-900/50">{m.generic_name} · {m.dosage_form} · {m.manufacturer.name}</span></span>
                {picked?.id === m.id && <Check className="h-5 w-5 text-electric" />}
              </button></li>
            ))}
            {cat.data?.items.length === 0 && <li className="text-sm text-navy-900/60">Not in the catalog? Ask an administrator to add it via Help &amp; Support.</li>}
          </ul>
        </Card>
        <Card title="2 · Price and first batch">
          {picked && <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-ice-50 p-3 text-sm"><strong>{picked.brand_name} {picked.strength}</strong>{picked.requires_prescription && <Badge tone="red">Rx</Badge>}<span className="text-navy-900/50">Reference {pkr(picked.reference_price)}</span></div>}
          <form onSubmit={submit} className="space-y-5" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Selling price per unit (Rs)" type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
              <Input label="Low-stock threshold" type="number" min={0} value={threshold} onChange={(e) => setThreshold(e.target.value)} />
            </div>
            <BatchFields f={f} />
            <Checkbox label="Publish to customers (only visible once your pharmacy is approved)" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
            <Button type="submit" disabled={!picked} loading={f.formState.isSubmitting}>Add to inventory</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
