"use client";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { Skeleton, StatusBadge } from "@/components/ui/feedback";
import { Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { Delivery } from "@/types/api";

const NEXT: Record<string, { s: string; label: string }[]> = {
  assigned: [{ s: "picked_up", label: "Picked up from pharmacy" }],
  picked_up: [{ s: "in_transit", label: "On the way" }, { s: "delivered", label: "Delivered" }],
  in_transit: [{ s: "delivered", label: "Delivered to customer" }],
};

export default function StatusUpdate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["delivery", id], queryFn: () => api<Delivery>(`/deliveries/${id}`) });
  if (!q.data) return <Skeleton className="h-60" />;
  const go = async (status: string) => {
    setBusy(true);
    try { await api(`/deliveries/${id}/status`, { method: "POST", body: { status, failure_reason: status === "failed" ? reason : null } }); toast.success("Status updated"); router.push(`/delivery/deliveries/${id}`); }
    catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const options = NEXT[q.data.status] || [];
  return (
    <>
      <PageHeader title="Update delivery status" subtitle={q.data.reservation_code || ""} actions={<StatusBadge status={q.data.status} />} />
      <Card className="max-w-xl space-y-4">
        {options.length === 0 ? <p className="text-sm text-navy-900/60">This delivery is closed.</p> : <>
          {options.map((o) => <Button key={o.s} size="lg" className="w-full" loading={busy} onClick={() => go(o.s)}>{o.label}</Button>)}
          <div className="border-t border-navy-900/5 pt-4">
            <Textarea label="Couldn't deliver? Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Customer unreachable, wrong address…" />
            <Button variant="danger" className="mt-3" disabled={!reason.trim()} loading={busy} onClick={() => go("failed")}>Mark failed</Button>
          </div>
        </>}
      </Card>
    </>
  );
}
