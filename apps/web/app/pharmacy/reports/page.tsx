"use client";
import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { Page, Reservation, StockTransaction } from "@/types/api";
import { downloadCsv, useAllInventory } from "../usePharmacy";

export default function Reports() {
  const toast = useToast();
  const inv = useAllInventory();
  const a = useQuery({ queryKey: ["ph-analytics", "90"], queryFn: () => api<{ top_collected: { name: string; units: number; value: number }[] }>("/analytics/pharmacy", { query: { days: 90 } }) });
  const reports = [
    { title: "Inventory valuation", body: "Every item with on-hand, reserved, available units, price and stock value.", run: () => downloadCsv("inventory-valuation.csv", (inv.data?.items || []).map((i) => ({ medicine: `${i.medicine.brand_name} ${i.medicine.strength}`, generic: i.medicine.generic_name, on_hand: i.quantity_on_hand, reserved: i.reserved_quantity, available: i.available_quantity, price: i.price, value: i.price * i.quantity_on_hand, status: i.stock_status }))) },
    { title: "Batch & expiry register", body: "All batches with manufacture and expiry dates — useful for inspections.", run: () => downloadCsv("batch-register.csv", (inv.data?.items || []).flatMap((i) => i.batches.map((b) => ({ medicine: `${i.medicine.brand_name} ${i.medicine.strength}`, batch: b.batch_number, mfg: b.manufacture_date, expiry: b.expiry_date, qty: b.quantity, supplier: b.supplier, expired: b.is_expired })))) },
    { title: "Sales via reservations (90 days)", body: "Units and value collected by medicine.", run: () => downloadCsv("reservation-sales-90d.csv", a.data?.top_collected || []) },
    { title: "Stock ledger (latest 200)", body: "Ledger entries for audit and reconciliation.", run: async () => { try { const t = await api<Page<StockTransaction>>("/inventory/transactions", { query: { page_size: 200 } }); downloadCsv("stock-ledger.csv", t.items.map((x) => ({ time: x.created_at, medicine: x.medicine_name, reason: x.reason, previous: x.previous_quantity, new: x.new_quantity, change: x.change, user: x.user_name }))); } catch (e) { toast.error(e); } } },
    { title: "Reservations (latest 100)", body: "Reservation codes, status, totals and customers.", run: async () => { try { const r = await api<Page<Reservation>>("/reservations/pharmacy", { query: { page_size: 100 } }); downloadCsv("reservations.csv", r.items.map((x) => ({ code: x.code, status: x.status, customer: x.customer_name, total: x.total_amount, created: x.created_at }))); } catch (e) { toast.error(e); } } },
  ];
  return (
    <>
      <PageHeader title="Sales & inventory reports" subtitle="Generated from your live data; downloads as CSV (opens in Excel)." />
      <div className="grid gap-4 md:grid-cols-2">
        {reports.map((r) => (
          <Card key={r.title}>
            <div className="flex gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-gradient text-white"><FileSpreadsheet className="h-5 w-5" /></span>
              <div className="flex-1"><h2 className="font-semibold">{r.title}</h2><p className="text-sm text-navy-900/60">{r.body}</p></div>
              <Button variant="secondary" size="sm" onClick={r.run} disabled={inv.isLoading}><Download className="h-4 w-4" />CSV</Button></div>
          </Card>
        ))}
      </div>
    </>
  );
}
