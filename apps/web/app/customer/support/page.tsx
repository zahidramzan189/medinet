"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { StatusBadge } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { fmtDate } from "@/lib/utils";
import type { Complaint } from "@/types/api";

type F = { category: string; subject: string; message: string; reservation_id: string };

export default function Support() {
  const toast = useToast();
  const tickets = useQuery({ queryKey: ["tickets"], queryFn: () => api<Complaint[]>("/users/me/complaints") });
  const f = useForm<F>({ defaultValues: { category: "reservation", subject: "", message: "", reservation_id: "" } });
  const submit = f.handleSubmit(async (v) => {
    if (v.subject.length < 3 || v.message.length < 5) { toast.error("Please add a subject and a short description"); return; }
    try { await api("/users/me/complaints", { method: "POST", body: { ...v, reservation_id: v.reservation_id ? Number(v.reservation_id) : null } }); toast.success("Ticket submitted"); f.reset(); tickets.refetch(); } catch (e) { toast.error(e); }
  });
  return (
    <>
      <PageHeader title="Help & support" subtitle="Questions about a reservation, a pharmacy or your account" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Open a ticket">
          <form onSubmit={submit} className="space-y-4">
            <Select label="Topic" options={[["reservation", "Reservation"], ["pharmacy", "Pharmacy"], ["pricing", "Pricing"], ["platform", "Website / app"], ["other", "Other"]].map(([value, label]) => ({ value, label }))} {...f.register("category")} />
            <Input label="Subject" {...f.register("subject")} />
            <Input label="Reservation ID (optional)" type="number" {...f.register("reservation_id")} />
            <Textarea label="Describe the issue" {...f.register("message")} />
            <Button type="submit" loading={f.formState.isSubmitting}>Submit</Button>
          </form>
          <p className="mt-4 text-sm text-navy-900/60">For quick answers see the <Link href="/faq" className="text-electric underline">FAQ</Link> or ask the assistant (bottom right). Medical emergency? Call 1122.</p>
        </Card>
        <Card title="My tickets">
          {tickets.data?.length ? <ul className="space-y-3">{tickets.data.map((t) => (
            <li key={t.id} className="rounded-xl border border-navy-900/5 p-4"><div className="flex justify-between gap-2"><p className="font-semibold">{t.subject}</p><StatusBadge status={t.status} /></div>
              <p className="text-xs text-navy-900/50">{fmtDate(t.created_at)} · {t.category}</p>{t.admin_response && <p className="mt-2 rounded-lg bg-ice-50 p-3 text-sm">{t.admin_response}</p>}</li>
          ))}</ul> : <p className="text-sm text-navy-900/60">No tickets yet.</p>}
        </Card>
      </div>
    </>
  );
}
