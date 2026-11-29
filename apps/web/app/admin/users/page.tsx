"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, PageHeader, Pagination } from "@/components/ui/data";
import { Badge, StatusBadge } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { ConfirmDialog, Modal } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Page, User } from "@/types/api";

export default function Users() {
  const toast = useToast();
  const { user: me } = useAuth();
  const [q, setQ] = useState(""); const [role, setRole] = useState(""); const [status, setStatus] = useState(""); const [page, setPage] = useState(1);
  const [act, setAct] = useState<{ u: User; to: string } | null>(null);
  const [create, setCreate] = useState(false);
  const [nu, setNu] = useState({ email: "", full_name: "", role: "delivery" });
  const list = useQuery({ queryKey: ["admin-users", q, role, status, page], queryFn: () => api<Page<User>>("/admin/users", { query: { q, role, status, page } }) });
  return (
    <>
      <PageHeader title="User management" actions={<Button onClick={() => setCreate(true)}><UserPlus className="h-4 w-4" />Create staff account</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <Input aria-label="Search users" placeholder="Name or email…" className="h-10 w-64" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <Select aria-label="Role" className="h-10" placeholder="All roles" value={role} onChange={(e) => setRole(e.target.value)} options={["customer", "pharmacist", "admin", "delivery", "analyst"].map((r) => ({ value: r, label: r }))} />
        <Select aria-label="Status" className="h-10" placeholder="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} options={["active", "pending_verification", "suspended", "deactivated"].map((r) => ({ value: r, label: r.replace("_", " ") }))} />
      </div>
      <DataTable rows={list.data?.items} loading={list.isLoading} error={list.error} rowKey={(u) => u.id} columns={[
        { key: "n", header: "User", cell: (u) => <><p className="font-semibold">{u.full_name}</p><p className="text-xs text-navy-900/50">{u.email}</p></> },
        { key: "r", header: "Role", cell: (u) => <Badge tone="blue">{u.role}</Badge> },
        { key: "s", header: "Status", cell: (u) => <StatusBadge status={u.status} /> },
        { key: "v", header: "Email", cell: (u) => u.email_verified ? "Verified" : <button className="text-sm font-semibold text-electric" onClick={async () => { try { await api(`/admin/users/${u.id}/verify-email`, { method: "POST" }); toast.success("Marked verified"); list.refetch(); } catch (e) { toast.error(e); } }}>Verify manually</button> },
        { key: "a", header: "", cell: (u) => u.id !== me?.id && (u.status === "suspended" || u.status === "deactivated"
          ? <button className="text-sm font-semibold text-success" onClick={() => setAct({ u, to: "active" })}>Reactivate</button>
          : <button className="text-sm font-semibold text-danger" onClick={() => setAct({ u, to: "suspended" })}>Suspend</button>) },
      ]} />
      {list.data && <Pagination page={page} pageSize={list.data.page_size} total={list.data.total} onChange={setPage} />}
      <ConfirmDialog open={!!act} onClose={() => setAct(null)} tone={act?.to === "active" ? "primary" : "danger"} title={`${act?.to === "active" ? "Reactivate" : "Suspend"} ${act?.u.full_name}?`}
        body={act?.to === "active" ? "They will be able to sign in again." : "They will be signed out and blocked from signing in."} confirmLabel="Confirm"
        onConfirm={async () => { try { await api(`/admin/users/${act!.u.id}/status`, { method: "POST", query: { status: act!.to } }); toast.success("Updated"); setAct(null); list.refetch(); } catch (e) { toast.error(e); } }} />
      <Modal open={create} onClose={() => setCreate(false)} title="Create staff account">
        <div className="space-y-4">
          <Input label="Full name" value={nu.full_name} onChange={(e) => setNu({ ...nu, full_name: e.target.value })} />
          <Input label="Email" type="email" value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} />
          <Select label="Role" value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value })} options={[{ value: "delivery", label: "Delivery personnel" }, { value: "analyst", label: "Network analyst" }, { value: "admin", label: "Administrator" }]} />
          <p className="text-xs text-navy-900/50">They receive an email link to set their own password. No password is shown or stored here.</p>
          <Button className="w-full" onClick={async () => { try { await api("/admin/users/staff", { method: "POST", query: nu }); toast.success("Account created"); setCreate(false); list.refetch(); } catch (e) { toast.error(e); } }}>Create</Button>
        </div>
      </Modal>
    </>
  );
}
