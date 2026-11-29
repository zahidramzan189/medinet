"use client";
import Link from "next/link";
import { DataTable, PageHeader } from "@/components/ui/data";
import { Badge } from "@/components/ui/feedback";
import { fmtDate } from "@/lib/utils";
import { useAllInventory } from "../../usePharmacy";

export default function Batches() {
  const inv = useAllInventory();
  const rows = (inv.data?.items || []).flatMap((i) => i.batches.map((b) => ({ i, b }))).sort((a, b) => a.b.expiry_date.localeCompare(b.b.expiry_date));
  return (
    <>
      <PageHeader title="Batch management" subtitle="Every batch across your inventory, earliest expiry first. Open an item to receive or adjust batches." />
      <DataTable rows={rows} loading={inv.isLoading} error={inv.error} rowKey={(r) => r.b.id} empty={{ title: "No batches recorded" }} columns={[
        { key: "m", header: "Medicine", cell: (r) => <Link href={`/pharmacy/inventory/${r.i.id}`} className="font-semibold hover:text-electric">{r.i.medicine.brand_name} {r.i.medicine.strength}</Link> },
        { key: "n", header: "Batch", cell: (r) => <span className="font-mono">{r.b.batch_number}</span> },
        { key: "q", header: "Qty", cell: (r) => r.b.quantity },
        { key: "mf", header: "Mfg", cell: (r) => fmtDate(r.b.manufacture_date) },
        { key: "e", header: "Expiry", cell: (r) => fmtDate(r.b.expiry_date) },
        { key: "s", header: "", cell: (r) => r.b.is_expired ? <Badge tone="red">Expired</Badge> : (r.b.days_to_expiry ?? 999) <= 60 ? <Badge tone="amber">{r.b.days_to_expiry}d</Badge> : <Badge tone="green">OK</Badge> },
        { key: "sup", header: "Supplier", cell: (r) => r.b.supplier || "—" },
      ]} />
    </>
  );
}
