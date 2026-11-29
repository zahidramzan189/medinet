"use client";
import { useState } from "react";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/data";
import { Input, Select, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { NotificationsView } from "@/features/account/shared";
import { api } from "@/lib/api";

export default function AdminNotifications() {
  const toast = useToast();
  const [role, setRole] = useState(""); const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { const r = await api<{ recipients: number }>("/admin/notifications/broadcast", { method: "POST", body: { role: role || null, title, body } }); toast.success(`Sent to ${r.recipients} user(s)`); setTitle(""); setBody(""); } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  return (
    <>
      <Card title="Broadcast a notification" className="mb-8">
        <div className="grid gap-4 md:grid-cols-[200px_1fr]">
          <Select label="Audience" placeholder="Everyone" value={role} onChange={(e) => setRole(e.target.value)} options={[["customer", "Customers"], ["pharmacist", "Pharmacies"], ["delivery", "Couriers"], ["analyst", "Analysts"], ["admin", "Admins"]].map(([value, label]) => ({ value, label }))} />
          <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <Textarea className="mt-4" label="Message" value={body} onChange={(e) => setBody(e.target.value)} />
        <Button className="mt-4" onClick={send} loading={busy} disabled={title.length < 2 || body.length < 2}><Megaphone className="h-4 w-4" />Send</Button>
      </Card>
      <NotificationsView />
    </>
  );
}
