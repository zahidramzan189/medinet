"use client";
import { Download, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { useToast } from "@/components/ui/toast";
import { csv } from "@/features/analytics/views";
import { api } from "@/lib/api";
import type { AuditLog, Page, Pharmacy, User } from "@/types/api";

export default function Reports() {
  const toast = useToast();
  const run = (name: string, f: () => Promise<Record<string, unknown>[]>) => async () => { try { const rows = await f(); rows.length ? csv(name, rows) : toast.info("No data for this report yet"); } catch (e) { toast.error(e); } };
  const REPORTS = [
    { t: "Pharmacy register", b: "All pharmacies with licence, city and verification status.", go: run("pharmacies.csv", async () => (await api<Page<Pharmacy>>("/admin/pharmacies", { query: { page_size: 100 } })).items.map((p) => ({ id: p.id, name: p.name, licence: p.license_number, city: p.city, status: p.status, verified: p.verified_at, sample: p.is_sample_data }))) },
    { t: "Users", b: "Accounts by role and status (no passwords or tokens).", go: run("users.csv", async () => (await api<Page<User>>("/admin/users", { query: { page_size: 100 } })).items.map((u) => ({ id: u.id, name: u.full_name, email: u.email, role: u.role, status: u.status, verified: u.email_verified }))) },
    { t: "Demand (90 days)", b: "Daily searches and reserved units.", go: run("demand-90d.csv", () => api("/analytics/demand-trends", { query: { days: 90 } })) },
    { t: "Regional availability", b: "Listings and in-stock rate per city.", go: run("regional.csv", () => api("/analytics/regional-availability")) },
    { t: "Shortage signals (30 days)", b: "Medicines with demand the network couldn't meet.", go: run("shortages.csv", async () => (await api<{ items: Record<string, unknown>[] }>("/analytics/shortages", { query: { days: 30 } })).items) },
    { t: "Audit trail (latest 200)", b: "Security-relevant actions for compliance review.", go: run("audit.csv", async () => (await api<Page<AuditLog>>("/admin/audit-logs", { query: { page_size: 200 } })).items.map((a) => ({ time: a.created_at, actor: a.actor_id, action: a.action, entity: a.entity_type, id: a.entity_id, ip: a.ip_address }))) },
  ];
  return (
    <>
      <PageHeader title="Reports" subtitle="Export live data as CSV." />
      <div className="grid gap-4 md:grid-cols-2">{REPORTS.map((r) => (
        <Card key={r.t}><div className="flex gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-gradient text-white"><FileSpreadsheet className="h-5 w-5" /></span>
          <div className="flex-1"><h2 className="font-semibold">{r.t}</h2><p className="text-sm text-navy-900/60">{r.b}</p></div><Button variant="secondary" size="sm" onClick={r.go}><Download className="h-4 w-4" />CSV</Button></div></Card>
      ))}</div>
    </>
  );
}
