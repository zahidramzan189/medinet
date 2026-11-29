"use client";
import { use, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, DataTable, PageHeader } from "@/components/ui/data";
import { ErrorState, SampleBadge, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { PharmacyMap } from "@/components/map/PharmacyMap";
import { api, fileUrl, tokenStore } from "@/lib/api";
import { fmtDate, titleCase } from "@/lib/utils";
import type { DocumentInfo, Pharmacy, User } from "@/types/api";

type Detail = { pharmacy: Pharmacy; owner: User | null; drap_registration: string | null; pharmacist_registration_no: string; documents: DocumentInfo[]; inventory_items: number };
type Decision = "approve" | "reject" | "suspend" | "under_review";

export default function VerificationDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const [dec, setDec] = useState<Decision | null>(null);
  const q = useQuery({ queryKey: ["admin-pharmacy", id], queryFn: () => api<Detail>(`/admin/pharmacies/${id}`) });
  if (q.error) return <ErrorState error={q.error} />;
  if (!q.data) return <Skeleton className="h-96" />;
  const { pharmacy: p, owner, documents } = q.data;
  const view = async (d: DocumentInfo) => {
    const r = await fetch(fileUrl(`/pharmacies/documents/${d.id}/file`), { headers: { Authorization: `Bearer ${tokenStore.get()}` } });
    if (!r.ok) { toast.error("Could not open document"); return; }
    window.open(URL.createObjectURL(await r.blob()), "_blank", "noopener");
  };
  const review = async (d: DocumentInfo, s: "accepted" | "rejected") => { try { await api(`/admin/documents/${d.id}/review`, { method: "POST", query: { review_status: s } }); q.refetch(); } catch (e) { toast.error(e); } };
  return (
    <>
      <PageHeader title={p.name} subtitle={`${p.address_line}, ${p.city}, ${p.province}`} actions={<>
        <StatusBadge status={p.status} />{p.is_sample_data && <SampleBadge />}
        {p.status !== "approved" && <Button variant="success" onClick={() => setDec("approve")}>Approve</Button>}
        {p.status !== "rejected" && p.status !== "approved" && <Button variant="danger" onClick={() => setDec("reject")}>Reject</Button>}
        {p.status === "approved" && <Button variant="danger" onClick={() => setDec("suspend")}>Suspend</Button>}
      </>} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card title="Licensing">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[["Drug sale licence", p.license_number], ["DRAP registration", q.data.drap_registration || "—"], ["Pharmacist in charge", p.pharmacist_in_charge], ["Pharmacy Council reg.", q.data.pharmacist_registration_no],
                ["Owner", owner ? `${owner.full_name} (${owner.email})` : "—"], ["Owner email verified", owner?.email_verified ? "Yes" : "No"], ["Phone", p.phone], ["Inventory items", q.data.inventory_items]].map(([k, v]) => (
                <div key={k as string}><dt className="text-navy-900/50">{k}</dt><dd className="font-semibold">{v}</dd></div>))}
            </dl>
            {p.status_reason && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm">Last decision note: {p.status_reason}</p>}
          </Card>
          <Card title="Documents">
            <DataTable rows={documents} rowKey={(d) => d.id} empty={{ title: "No documents uploaded" }} columns={[
              { key: "t", header: "Type", cell: (d) => titleCase(d.doc_type) },
              { key: "f", header: "File", cell: (d) => <button onClick={() => view(d)} className="inline-flex items-center gap-1 text-electric hover:underline"><Eye className="h-4 w-4" />{d.original_name}</button> },
              { key: "u", header: "Uploaded", cell: (d) => fmtDate(d.created_at) },
              { key: "s", header: "Review", cell: (d) => <StatusBadge status={d.review_status} /> },
              { key: "a", header: "", cell: (d) => <span className="flex gap-3 text-sm"><button className="font-semibold text-success" onClick={() => review(d, "accepted")}>Accept</button><button className="font-semibold text-danger" onClick={() => review(d, "rejected")}>Reject</button></span> },
            ]} />
          </Card>
        </div>
        <Card title="Location"><PharmacyMap pharmacies={[p]} height={320} /></Card>
      </div>
      {dec && <ConfirmDialog open onClose={() => setDec(null)} tone={dec === "approve" ? "primary" : "danger"} title={`${titleCase(dec)} ${p.name}?`}
        body={dec === "approve" ? "The pharmacy and its published inventory become visible to customers." : "The owner is notified with your reason."}
        withNote={dec === "approve" ? true : "required"} notePlaceholder="Reason / note to the pharmacy" confirmLabel={titleCase(dec)}
        onConfirm={async (reason) => { try { await api(`/admin/pharmacies/${p.id}/decision`, { method: "POST", body: { decision: dec, reason } }); toast.success("Decision recorded"); setDec(null); q.refetch(); } catch (e) { toast.error(e); } }} />}
    </>
  );
}
