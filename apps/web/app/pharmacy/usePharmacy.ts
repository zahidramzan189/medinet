"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { InventoryItem, Page, Pharmacy } from "@/types/api";

export const useMyPharmacy = () => useQuery({ queryKey: ["my-pharmacy"], queryFn: () => api<Pharmacy>("/pharmacies/me/profile") });
export const useAllInventory = (status?: string) => useQuery({ queryKey: ["inventory-all", status], queryFn: () => api<Page<InventoryItem>>("/inventory", { query: { page_size: 100, status, with_batches: true } }) });

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
