"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, PageHeader, Pagination } from "@/components/ui/data";
import { Badge } from "@/components/ui/feedback";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog, Modal } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { pkr } from "@/lib/utils";
import type { Category, Medicine, Page } from "@/types/api";

const FORMS = ["tablet", "capsule", "syrup", "suspension", "injection", "cream", "ointment", "drops", "inhaler", "sachet", "gel", "other"];
const blank = { brand_name: "", generic_name: "", strength: "", dosage_form: "tablet", pack_size: "", manufacturer_name: "", category_id: "", drap_registration_no: "", requires_prescription: false, is_controlled: false, reference_price: "", description: "", ingredients: "", is_verified: true };

export default function Catalog() {
  const toast = useToast();
  const [q, setQ] = useState(""); const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<{ id?: number; f: typeof blank } | null>(null);
  const [del, setDel] = useState<Medicine | null>(null);
  const list = useQuery({ queryKey: ["admin-meds", q, page], queryFn: () => api<Page<Medicine>>("/admin/medicines", { query: { q, page } }) });
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/medicines/categories") });
  const open = (m?: Medicine) => setEdit(m ? { id: m.id, f: { ...blank, ...m, pack_size: m.pack_size || "", manufacturer_name: m.manufacturer.name, category_id: m.category ? String(m.category.id) : "", drap_registration_no: m.drap_registration_no || "", reference_price: m.reference_price ? String(m.reference_price) : "", description: m.description || "", ingredients: m.ingredients.map((i) => i.name + (i.amount ? `:${i.amount}` : "")).join(", ") } } : { f: { ...blank } });
  const save = async () => {
    if (!edit) return;
    const f = edit.f;
    const body = { ...f, category_id: f.category_id ? Number(f.category_id) : null, reference_price: f.reference_price ? Number(f.reference_price) : null, pack_size: f.pack_size || null, drap_registration_no: f.drap_registration_no || null, description: f.description || null,
      ingredients: f.ingredients.split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const [name, amount] = s.split(":"); return { name: name.trim(), amount: amount?.trim() || null }; }) };
    try { await api(edit.id ? `/admin/medicines/${edit.id}` : "/admin/medicines", { method: edit.id ? "PUT" : "POST", body }); toast.success("Catalog updated"); setEdit(null); list.refetch(); } catch (e) { toast.error(e); }
  };
  const set = (k: keyof typeof blank, v: string | boolean) => setEdit((e) => e && { ...e, f: { ...e.f, [k]: v } });
  return (
    <>
      <PageHeader title="Medicine catalog" subtitle="The verified source of truth for search. Cross-check entries against the DRAP drug register." actions={<Button onClick={() => open()}><Plus className="h-4 w-4" />Add medicine</Button>} />
      <Input aria-label="Search catalog" placeholder="Search…" className="mb-4 h-10 w-72" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      <DataTable rows={list.data?.items} loading={list.isLoading} error={list.error} rowKey={(m) => m.id} onRowClick={open} columns={[
        { key: "b", header: "Brand", cell: (m) => <strong>{m.brand_name} {m.strength}</strong> }, { key: "g", header: "Generic", cell: (m) => m.generic_name },
        { key: "f", header: "Form", cell: (m) => m.dosage_form }, { key: "m", header: "Manufacturer", cell: (m) => m.manufacturer.name },
        { key: "c", header: "Category", cell: (m) => m.category?.name || "—" }, { key: "p", header: "Ref. price", cell: (m) => pkr(m.reference_price) },
        { key: "rx", header: "Rx", cell: (m) => m.requires_prescription && <Badge tone="red">Rx</Badge> },
        { key: "v", header: "Verified", cell: (m) => m.is_verified ? <Badge tone="green">Yes</Badge> : <Badge tone="amber">No</Badge> },
        { key: "d", header: "", cell: (m) => <button aria-label="Archive" onClick={(e) => { e.stopPropagation(); setDel(m); }} className="text-navy-900/40 hover:text-danger"><Trash2 className="h-4 w-4" /></button> },
      ]} />
      {list.data && <Pagination page={page} pageSize={list.data.page_size} total={list.data.total} onChange={setPage} />}
      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit medicine" : "Add medicine"}>
        {edit && <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Brand name" value={edit.f.brand_name} onChange={(e) => set("brand_name", e.target.value)} />
          <Input label="Generic name" value={edit.f.generic_name} onChange={(e) => set("generic_name", e.target.value)} />
          <Input label="Strength" value={edit.f.strength} onChange={(e) => set("strength", e.target.value)} />
          <Select label="Dosage form" value={edit.f.dosage_form} onChange={(e) => set("dosage_form", e.target.value)} options={FORMS.map((f) => ({ value: f, label: f }))} />
          <Input label="Manufacturer" value={edit.f.manufacturer_name} onChange={(e) => set("manufacturer_name", e.target.value)} />
          <Select label="Category" placeholder="None" value={edit.f.category_id} onChange={(e) => set("category_id", e.target.value)} options={(cats.data || []).map((c) => ({ value: c.id, label: c.name }))} />
          <Input label="Pack size" value={edit.f.pack_size} onChange={(e) => set("pack_size", e.target.value)} />
          <Input label="DRAP registration no." value={edit.f.drap_registration_no} onChange={(e) => set("drap_registration_no", e.target.value)} />
          <Input label="Reference price (Rs)" type="number" value={edit.f.reference_price} onChange={(e) => set("reference_price", e.target.value)} />
          <Input label="Active ingredients" hint="Comma separated, optional amount: Paracetamol:500 mg, Caffeine:65 mg" value={edit.f.ingredients} onChange={(e) => set("ingredients", e.target.value)} />
          <div className="sm:col-span-2"><Textarea label="Description" value={edit.f.description} onChange={(e) => set("description", e.target.value)} /></div>
          <Checkbox label="Prescription required" checked={edit.f.requires_prescription} onChange={(e) => set("requires_prescription", e.target.checked)} />
          <Checkbox label="Controlled substance" checked={edit.f.is_controlled} onChange={(e) => set("is_controlled", e.target.checked)} />
          <Checkbox label="Verified (visible in search)" checked={edit.f.is_verified} onChange={(e) => set("is_verified", e.target.checked)} />
          <div className="sm:col-span-2"><Button onClick={save}>Save</Button></div>
        </div>}
      </Modal>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} tone="danger" title="Archive medicine?" body="It disappears from search and can no longer be added to inventory. Existing records are kept." confirmLabel="Archive"
        onConfirm={async () => { try { await api(`/admin/medicines/${del!.id}`, { method: "DELETE" }); setDel(null); list.refetch(); } catch (e) { toast.error(e); } }} />
    </>
  );
}
