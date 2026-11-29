"use client";
/** Network analytics views shared by the Admin and Network Analyst dashboards. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Brain, Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, DataTable, PageHeader, Tabs } from "@/components/ui/data";
import { Badge, EmptyState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { BarsChart, TrendChart } from "@/components/charts/Charts";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDateTime } from "@/lib/utils";
import { CITY_PRESETS } from "@/hooks/useLocation";

type Trend = { date: string; searches: number; reserved_units: number };
type Region = { city: string; pharmacies: number; listings: number; in_stock: number; out_of_stock: number; availability_rate: number | null; units: number };
type Shortage = { window_days: number; zero_result_searches: number; items: { medicine_id: number; name: string; searches: number; pharmacies_in_stock: number; shortage_index: number }[] };

export function csv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const body = [cols.join(","), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" })); a.download = name; a.click();
}

export function DemandView({ title = "Medicine demand analytics" }: { title?: string }) {
  const [days, setDays] = useState<"14" | "30" | "90">("30");
  const [city, setCity] = useState("");
  const trend = useQuery({ queryKey: ["demand-trends", days, city], queryFn: () => api<Trend[]>("/analytics/demand-trends", { query: { days, city } }) });
  const top = useQuery({ queryKey: ["top-meds", days], queryFn: () => api<{ medicine_id: number; name: string; searches: number }[]>("/analytics/top-medicines", { query: { days } }) });
  return (
    <>
      <PageHeader title={title} subtitle="Searches and reserved units — real platform activity" actions={<>
        <Select aria-label="City" className="h-10" placeholder="All cities" value={city} onChange={(e) => setCity(e.target.value)} options={CITY_PRESETS.map((c) => ({ value: c.label, label: c.label }))} />
        <Tabs value={days} onChange={setDays} tabs={[{ value: "14", label: "14d" }, { value: "30", label: "30d" }, { value: "90", label: "90d" }]} />
        <Button variant="secondary" onClick={() => csv("demand.csv", trend.data || [])}><Download className="h-4 w-4" />CSV</Button></>} />
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card title="Daily demand">{trend.data ? <TrendChart data={trend.data} x="date" series={[{ key: "searches", label: "Searches" }, { key: "reserved_units", label: "Units reserved" }]} height={340} /> : <Skeleton className="h-80" />}</Card>
        <Card title="Most searched medicines">{top.data ? top.data.length ? <BarsChart horizontal data={top.data} x="name" series={[{ key: "searches", label: "Searches" }]} height={340} /> : <p className="text-sm text-navy-900/60">No searches yet.</p> : <Skeleton className="h-80" />}</Card>
      </div>
    </>
  );
}

export function RegionalView() {
  const q = useQuery({ queryKey: ["regional"], queryFn: () => api<Region[]>("/analytics/regional-availability") });
  return (
    <>
      <PageHeader title="Regional availability" subtitle="Published listings at approved pharmacies, by city" actions={<Button variant="secondary" onClick={() => csv("regional.csv", q.data || [])}><Download className="h-4 w-4" />CSV</Button>} />
      <Card title="Availability rate by city" className="mb-6">{q.data ? <BarsChart data={q.data.map((r) => ({ ...r, rate: Math.round((r.availability_rate || 0) * 100) }))} x="city" series={[{ key: "rate", label: "% listings in stock" }]} /> : <Skeleton className="h-72" />}</Card>
      <DataTable rows={q.data} loading={q.isLoading} error={q.error} rowKey={(r) => r.city} empty={{ title: "No approved pharmacies yet" }} columns={[
        { key: "c", header: "City", cell: (r) => <strong>{r.city}</strong> }, { key: "p", header: "Pharmacies", cell: (r) => r.pharmacies },
        { key: "l", header: "Listings", cell: (r) => r.listings }, { key: "i", header: "In stock", cell: (r) => r.in_stock }, { key: "o", header: "Out of stock", cell: (r) => r.out_of_stock },
        { key: "r", header: "Availability", cell: (r) => r.availability_rate != null ? <Badge tone={r.availability_rate > 0.8 ? "green" : r.availability_rate > 0.5 ? "amber" : "red"}>{Math.round(r.availability_rate * 100)}%</Badge> : "—" },
        { key: "u", header: "Units available", cell: (r) => r.units.toLocaleString() },
      ]} />
    </>
  );
}

export function ShortageView({ title = "Shortage monitoring" }: { title?: string }) {
  const [days, setDays] = useState<"7" | "14" | "30">("14");
  const s = useQuery({ queryKey: ["shortages", days], queryFn: () => api<Shortage>("/analytics/shortages", { query: { days } }) });
  const t = useQuery({ queryKey: ["shortage-trend"], queryFn: () => api<{ date: string; searches: number; unfulfilled: number; unfulfilled_rate: number }[]>("/analytics/shortage-trend") });
  return (
    <>
      <PageHeader title={title} subtitle="Shortage index = searches ÷ (pharmacies with stock + 1). High values mean demand that the network can't meet." actions={<Tabs value={days} onChange={setDays} tabs={[{ value: "7", label: "7d" }, { value: "14", label: "14d" }, { value: "30", label: "30d" }]} />} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Unfulfilled searches over time">{t.data ? <TrendChart data={t.data} x="date" series={[{ key: "searches", label: "Searches" }, { key: "unfulfilled", label: "No results" }]} /> : <Skeleton className="h-72" />}</Card>
        <Card title={`Top shortage signals (${s.data?.zero_result_searches ?? 0} zero-result searches)`}>{s.data ? s.data.items.length ? <BarsChart horizontal data={s.data.items.slice(0, 10)} x="name" series={[{ key: "shortage_index", label: "Shortage index" }]} /> : <p className="text-sm text-navy-900/60">No signals.</p> : <Skeleton className="h-72" />}</Card>
      </div>
      <div className="mt-6"><DataTable rows={s.data?.items} loading={s.isLoading} rowKey={(r) => r.medicine_id} columns={[
        { key: "n", header: "Medicine", cell: (r) => <strong>{r.name}</strong> }, { key: "s", header: "Searches", cell: (r) => r.searches },
        { key: "p", header: "Pharmacies in stock", cell: (r) => r.pharmacies_in_stock },
        { key: "i", header: "Shortage index", cell: (r) => <Badge tone={r.shortage_index > 20 ? "red" : r.shortage_index > 5 ? "amber" : "green"}>{r.shortage_index}</Badge> },
      ]} /></div>
    </>
  );
}

type Preds = { status: string; message?: string; version?: string; metrics?: Record<string, number | null>; trained_at?: string; series: { medicine_id: number; name: string; city: string; points: { date: string; predicted: number; lower: number; upper: number }[] }[] };
type ModelRow = { id: number; version: string; algorithm: string; trained_at: string; training_rows: number; metrics: Record<string, number | null> | null; status: string; is_active: boolean; notes: string | null };

export function PredictionsView() {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const p = useQuery({ queryKey: ["predictions"], queryFn: () => api<Preds>("/ai/predictions") });
  const models = useQuery({ queryKey: ["models"], queryFn: () => api<ModelRow[]>("/ai/models") });
  const [sel, setSel] = useState(0);
  const series = p.data?.series[sel];
  const train = async () => {
    setBusy(true);
    try { const r = await api<{ status: string; notes: string }>("/ai/models/demand/train", { method: "POST" }); r.status === "trained" ? toast.success("Model retrained") : toast.info(r.notes); p.refetch(); models.refetch(); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const m = p.data?.metrics;
  return (
    <>
      <PageHeader title="AI demand predictions" subtitle="Gradient-boosted forecast validated against a seasonal-naive baseline on a chronological hold-out." actions={user?.role === "admin" && <Button onClick={train} loading={busy}><RefreshCw className="h-4 w-4" />Retrain now</Button>} />
      {p.isLoading ? <Skeleton className="h-80" /> : p.data?.status !== "trained" ? (
        <div className="card"><EmptyState art="box" title="Not enough data for a reliable forecast" body={p.data?.message || "The model needs at least several weeks of search and reservation history. Forecasts will appear automatically once enough real activity exists."} /></div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[["MAE (units/day)", m?.mae], ["RMSE", m?.rmse], ["WAPE", m?.wape != null ? `${Math.round(m.wape * 100)}%` : "—"], ["Baseline MAE", m?.baseline_mae_seasonal_naive], ["Skill vs baseline", m?.skill_vs_baseline != null ? `${Math.round(m.skill_vs_baseline * 100)}%` : "—"]].map(([l, v]) => (
              <div key={l as string} className="card p-4"><p className="text-xs text-navy-900/60">{l}</p><p className="font-display text-2xl font-bold">{v ?? "—"}</p></div>
            ))}
          </div>
          {m?.skill_vs_baseline != null && m.skill_vs_baseline < 0 && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">The model currently performs worse than the simple baseline — treat forecasts as indicative only.</p>}
          <Card title="14-day forecast" action={<Select aria-label="Series" className="h-9" value={String(sel)} onChange={(e) => setSel(+e.target.value)} options={p.data.series.map((s, i) => ({ value: i, label: `${s.name} · ${s.city}` }))} />}>
            {series ? <TrendChart area={false} data={series.points} x="date" series={[{ key: "predicted", label: "Predicted units" }, { key: "lower", label: "Lower bound (P10)", color: "#94A3B8" }, { key: "upper", label: "Upper bound (P90)", color: "#94A3B8" }]} /> : <p className="text-sm">No series.</p>}
          </Card>
        </>
      )}
      <Card title="Model registry" className="mt-6">
        <DataTable rows={models.data} loading={models.isLoading} rowKey={(r) => r.id} empty={{ title: "No training runs yet" }} columns={[
          { key: "v", header: "Version", cell: (r) => <span className="font-mono text-xs">{r.version}</span> }, { key: "t", header: "Trained", cell: (r) => fmtDateTime(r.trained_at) },
          { key: "s", header: "Status", cell: (r) => <StatusBadge status={r.status} /> }, { key: "rows", header: "Rows", cell: (r) => r.training_rows },
          { key: "mae", header: "MAE", cell: (r) => r.metrics?.mae ?? "—" }, { key: "a", header: "Active", cell: (r) => r.is_active ? <Badge tone="green"><Brain className="h-3 w-3" />Active</Badge> : "" },
          { key: "n", header: "Notes", cell: (r) => <span className="text-xs">{r.notes}</span> },
        ]} />
      </Card>
    </>
  );
}
