"use client";
import { useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, PageHeader } from "@/components/ui/data";
import { Input } from "@/components/ui/form";
import { ConfirmDialog, Modal } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { Category } from "@/types/api";

export default function Categories() {
  const toast = useToast();
  const q = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/medicines/categories") });
  const [edit, setEdit] = useState<{ id?: number; name: string; slug: string; description: string; icon: string } | null>(null);
  const [del, setDel] = useState<Category | null>(null);
  const save = async () => {
    if (!edit) return;
    const { id, ...body } = edit;
    try { await api(id ? `/admin/categories/${id}` : "/admin/categories", { method: id ? "PUT" : "POST", body: { ...body, description: body.description || null, icon: body.icon || null } }); setEdit(null); q.refetch(); toast.success("Saved"); } catch (e) { toast.error(e); }
  };
  return (
    <>
      <PageHeader title="Medicine categories" actions={<Button onClick={() => setEdit({ name: "", slug: "", description: "", icon: "" })}><Plus className="h-4 w-4" />Add category</Button>} />
      <DataTable rows={q.data} loading={q.isLoading} rowKey={(c) => c.id} onRowClick={(c) => setEdit({ id: c.id, name: c.name, slug: c.slug, description: c.description || "", icon: c.icon || "" })} columns={[
        { key: "i", header: "", cell: (c) => <Image src={c.icon || "/assets/illustrations/capsule-3d.svg"} alt="" width={36} height={36} /> },
        { key: "n", header: "Name", cell: (c) => <strong>{c.name}</strong> }, { key: "s", header: "Slug", cell: (c) => <span className="font-mono text-xs">{c.slug}</span> },
        { key: "d", header: "Description", cell: (c) => c.description || "—" },
        { key: "x", header: "", cell: (c) => <button className="text-sm text-danger" onClick={(e) => { e.stopPropagation(); setDel(c); }}>Delete</button> },
      ]} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit category" : "New category"}>
        {edit && <div className="space-y-4">
          <Input label="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value, slug: edit.id ? edit.slug : e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") })} />
          <Input label="Slug" value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} />
          <Input label="Description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          <Input label="Icon path" hint="e.g. /assets/categories/cardio.svg" value={edit.icon} onChange={(e) => setEdit({ ...edit, icon: e.target.value })} />
          <Button onClick={save}>Save</Button>
        </div>}
      </Modal>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} tone="danger" title="Delete category?" body="Medicines in it become uncategorised." confirmLabel="Delete"
        onConfirm={async () => { try { await api(`/admin/categories/${del!.id}`, { method: "DELETE" }); setDel(null); q.refetch(); } catch (e) { toast.error(e); } }} />
    </>
  );
}
