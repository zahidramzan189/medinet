"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, PageHeader } from "@/components/ui/data";
import { Badge } from "@/components/ui/feedback";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { ConfirmDialog, Modal } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";

type Staff = { id: number; user_id: number; full_name: string; email: string; staff_role: string; can_manage_inventory: boolean; can_process_reservations: boolean; is_active: boolean };

export default function StaffPage() {
  const toast = useToast();
  const q = useQuery({ queryKey: ["staff"], queryFn: () => api<Staff[]>("/pharmacies/me/staff") });
  const [open, setOpen] = useState(false);
  const [remove, setRemove] = useState<Staff | null>(null);
  const [form, setForm] = useState({ full_name: "", email: "", staff_role: "assistant", can_manage_inventory: true, can_process_reservations: true });
  const add = async () => {
    try { await api("/pharmacies/me/staff", { method: "POST", body: form }); toast.success("Invitation sent — they'll set a password by email"); setOpen(false); q.refetch(); } catch (e) { toast.error(e); }
  };
  return (
    <>
      <PageHeader title="Staff management" subtitle="Only the owner can add or remove staff. Permissions are enforced by the server." actions={<Button onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" />Add staff</Button>} />
      <DataTable rows={q.data} loading={q.isLoading} error={q.error} rowKey={(s) => s.id} columns={[
        { key: "n", header: "Name", cell: (s) => <><p className="font-semibold">{s.full_name}</p><p className="text-xs text-navy-900/50">{s.email}</p></> },
        { key: "r", header: "Role", cell: (s) => <Badge tone={s.staff_role === "owner" ? "navy" : "blue"}>{s.staff_role}</Badge> },
        { key: "i", header: "Inventory", cell: (s) => (s.can_manage_inventory ? "✓" : "—") },
        { key: "res", header: "Reservations", cell: (s) => (s.can_process_reservations ? "✓" : "—") },
        { key: "a", header: "Status", cell: (s) => <Badge tone={s.is_active ? "green" : "gray"}>{s.is_active ? "Active" : "Inactive"}</Badge> },
        { key: "x", header: "", cell: (s) => s.staff_role !== "owner" && s.is_active && <button onClick={() => setRemove(s)} className="text-sm text-danger hover:underline">Deactivate</button> },
      ]} />
      <Modal open={open} onClose={() => setOpen(false)} title="Add staff member">
        <div className="space-y-4">
          <Input label="Full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Select label="Role" value={form.staff_role} onChange={(e) => setForm({ ...form, staff_role: e.target.value })} options={[{ value: "pharmacist", label: "Pharmacist" }, { value: "assistant", label: "Assistant" }]} />
          <Checkbox label="Can manage inventory" checked={form.can_manage_inventory} onChange={(e) => setForm({ ...form, can_manage_inventory: e.target.checked })} />
          <Checkbox label="Can process reservations" checked={form.can_process_reservations} onChange={(e) => setForm({ ...form, can_process_reservations: e.target.checked })} />
          <Button className="w-full" onClick={add}>Send invitation</Button>
        </div>
      </Modal>
      <ConfirmDialog open={!!remove} onClose={() => setRemove(null)} tone="danger" title="Deactivate staff member?" body={`${remove?.full_name} will lose access to this pharmacy.`} confirmLabel="Deactivate"
        onConfirm={async () => { try { await api(`/pharmacies/me/staff/${remove!.id}`, { method: "DELETE" }); toast.success("Deactivated"); setRemove(null); q.refetch(); } catch (e) { toast.error(e); } }} />
    </>
  );
}
