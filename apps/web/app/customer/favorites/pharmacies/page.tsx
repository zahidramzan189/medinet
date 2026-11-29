"use client";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { HeartOff } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/data";
import { EmptyState, SampleBadge, Skeleton } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { Medicine, Pharmacy } from "@/types/api";

export default function FavPharmacies() {
  const toast = useToast();
  const q = useQuery({ queryKey: ["favorites"], queryFn: () => api<{ medicines: Medicine[]; pharmacies: Pharmacy[] }>("/users/me/favorites") });
  const remove = async (id: number) => { try { await api("/users/me/favorites", { method: "DELETE", query: { pharmacy_id: id } }); q.refetch(); toast.success("Removed"); } catch (e) { toast.error(e); } };
  return (
    <>
      <PageHeader title="Favorite pharmacies" />
      {q.isLoading ? <Skeleton className="h-48" /> : !q.data?.pharmacies.length ? <div className="card"><EmptyState title="No saved pharmacies" action={<LinkButton href="/customer/pharmacies">Browse pharmacies</LinkButton>} /></div> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {q.data.pharmacies.map((p) => (
            <div key={p.id} className="card overflow-hidden">
              <Image src={p.image_url || "/assets/pharmacy/storefront-2.svg"} alt="" width={600} height={400} className="h-36 w-full object-cover" />
              <div className="p-4">
                <Link href={`/customer/pharmacies/${p.id}`} className="flex items-center gap-2 font-semibold hover:text-electric">{p.name}{p.is_sample_data && <SampleBadge />}</Link>
                <p className="text-sm text-navy-900/60">{p.address_line}, {p.city}</p>
                <button onClick={() => remove(p.id)} className="mt-3 inline-flex items-center gap-1 text-sm text-navy-900/50 hover:text-danger"><HeartOff className="h-4 w-4" />Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
