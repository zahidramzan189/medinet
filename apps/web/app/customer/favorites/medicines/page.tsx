"use client";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { HeartOff } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/data";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { medicineImage } from "@/lib/utils";
import type { Medicine, Pharmacy } from "@/types/api";

export default function FavMedicines() {
  const toast = useToast();
  const q = useQuery({ queryKey: ["favorites"], queryFn: () => api<{ medicines: Medicine[]; pharmacies: Pharmacy[] }>("/users/me/favorites") });
  const remove = async (id: number) => { try { await api("/users/me/favorites", { method: "DELETE", query: { medicine_id: id } }); q.refetch(); toast.success("Removed"); } catch (e) { toast.error(e); } };
  return (
    <>
      <PageHeader title="Favorite medicines" subtitle="Quick access to medicines you check often" />
      {q.isLoading ? <Skeleton className="h-48" /> : !q.data?.medicines.length ? <div className="card"><EmptyState title="No saved medicines" body="Tap Save on any medicine page." action={<LinkButton href="/customer/search">Search</LinkButton>} /></div> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {q.data.medicines.map((m) => (
            <div key={m.id} className="card p-4">
              <Image src={medicineImage(m.dosage_form)} alt="" width={400} height={300} className="rounded-xl" />
              <Link href={`/customer/medicines/${m.id}`} className="mt-3 block font-semibold hover:text-electric">{m.brand_name} {m.strength}</Link>
              <p className="text-sm text-navy-900/60">{m.generic_name}</p>
              <div className="mt-3 flex gap-2"><LinkButton size="sm" href={`/customer/compare?medicine=${m.id}`}>Check stock</LinkButton>
                <button onClick={() => remove(m.id)} className="inline-flex items-center gap-1 text-sm text-navy-900/50 hover:text-danger"><HeartOff className="h-4 w-4" />Remove</button></div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
