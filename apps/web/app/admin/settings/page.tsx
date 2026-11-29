"use client";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { Skeleton } from "@/components/ui/feedback";
import { Checkbox, Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";

type S = { reservation_hold_hours: number; low_stock_default_threshold: number; expiry_alert_days: number; maintenance_mode: boolean; allow_delivery: boolean; support_email: string };

type EmailStatus = { configured: boolean; host: string | null; port: number; user: string | null; from: string; delivery: string };

function EmailCard() {
  const toast = useToast();
  const st = useQuery({ queryKey: ["email-status"], queryFn: () => api<EmailStatus>("/admin/email/status") });
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ sent: boolean; message: string } | null>(null);
  const test = async () => {
    setBusy(true); setResult(null);
    try { const r = await api<{ sent: boolean; message: string }>("/admin/email/test", { method: "POST", query: { to: to || undefined } }); setResult(r); r.sent ? toast.success(r.message) : toast.error(new Error(r.message)); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  return (
    <Card title="Email delivery" className="max-w-2xl">
      {st.data ? (
        <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-sm">
          <dt className="text-slate-500">Status</dt><dd className={st.data.configured ? "font-semibold text-success" : "font-semibold text-warning"}>{st.data.configured ? "SMTP configured" : "Not configured — emails are only printed in the API log"}</dd>
          <dt className="text-slate-500">Server</dt><dd>{st.data.host ? `${st.data.host}:${st.data.port}` : "—"}</dd>
          <dt className="text-slate-500">Account</dt><dd>{st.data.user || "—"}</dd>
          <dt className="text-slate-500">From</dt><dd>{st.data.from}</dd>
        </dl>
      ) : <Skeleton className="h-20" />}
      <div className="mt-5 flex flex-wrap items-end gap-3">
        <div className="min-w-[240px] flex-1"><Input label="Send a test email to" type="email" placeholder="Leave empty to use your admin email" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <Button onClick={test} loading={busy} variant="secondary">Send test email</Button>
      </div>
      {result && <p className={`mt-3 rounded-xl px-3 py-2 text-sm ${result.sent ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{result.message}</p>}
      <p className="mt-3 text-xs text-slate-500">To use Gmail: enable 2-Step Verification, create an App Password, and set SMTP_HOST=smtp.gmail.com, SMTP_PORT=587, SMTP_USER, SMTP_PASSWORD and SMTP_FROM in apps/api/.env, then restart the API.</p>
    </Card>
  );
}

export default function SystemSettings() {
  const toast = useToast();
  const q = useQuery({ queryKey: ["sys-settings"], queryFn: () => api<S>("/admin/settings") });
  const [s, setS] = useState<S | null>(null);
  useEffect(() => { if (q.data) setS(q.data); }, [q.data]);
  if (!s) return <Skeleton className="h-80" />;
  const save = async () => { try { setS(await api<S>("/admin/settings", { method: "PUT", body: s })); toast.success("Settings saved"); } catch (e) { toast.error(e); } };
  return (
    <>
      <PageHeader title="System settings" subtitle="Changes are audited. Secrets (database, JWT, SMTP, LLM keys) live only in server environment variables." />
      <Card className="max-w-2xl space-y-4">
        <Input label="Reservation hold (hours)" type="number" min={1} value={s.reservation_hold_hours} onChange={(e) => setS({ ...s, reservation_hold_hours: Math.max(1, +e.target.value) })} />
        <Input label="Default low-stock threshold" type="number" min={0} value={s.low_stock_default_threshold} onChange={(e) => setS({ ...s, low_stock_default_threshold: +e.target.value })} />
        <Input label="Expiry alert window (days)" type="number" min={1} value={s.expiry_alert_days} onChange={(e) => setS({ ...s, expiry_alert_days: +e.target.value })} />
        <Input label="Support email" type="email" value={s.support_email} onChange={(e) => setS({ ...s, support_email: e.target.value })} />
        <Checkbox label="Allow home delivery" checked={s.allow_delivery} onChange={(e) => setS({ ...s, allow_delivery: e.target.checked })} />
        <Checkbox label="Maintenance mode banner" checked={s.maintenance_mode} onChange={(e) => setS({ ...s, maintenance_mode: e.target.checked })} />
        <Button onClick={save}>Save settings</Button>
      </Card>
      <div className="mt-6"><EmailCard /></div>
    </>
  );
}
