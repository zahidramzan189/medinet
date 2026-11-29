"use client";
import { NetworkGlobe } from "@/components/fx/NetworkGlobe";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Package, Truck, XCircle } from "lucide-react";
import { PageHeader, StatCard } from "@/components/ui/data";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { DeliveryList } from "./DeliveryList";

export default function DeliveryDashboard() {
  const { user } = useAuth();
  const s = useQuery({ queryKey: ["delivery-stats"], queryFn: () => api<{ active: number; delivered_today: number; delivered_total: number; failed_total: number }>("/deliveries/mine/stats") });
  return (
    <>
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-hero-navy p-8 sm:p-10 min-h-[220px] [&>:not([aria-hidden])]:relative [&>:not([aria-hidden])]:z-10 text-white">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 hidden h-[420px] w-[420px] opacity-90 md:block"><NetworkGlobe dots={900} /></div>
        <p className="text-sm text-cyan-glow">Delivery dashboard</p><h1 className="mt-1 text-3xl font-bold">Ready to roll, {user?.full_name.split(" ")[0]}</h1>
      </section>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active" value={s.data?.active ?? 0} icon={Truck} loading={s.isLoading} />
        <StatCard label="Delivered today" value={s.data?.delivered_today ?? 0} icon={Package} tone="cyan" loading={s.isLoading} />
        <StatCard label="Delivered total" value={s.data?.delivered_total ?? 0} icon={CheckCircle2} tone="green" loading={s.isLoading} />
        <StatCard label="Failed" value={s.data?.failed_total ?? 0} icon={XCircle} tone="red" loading={s.isLoading} />
      </div>
      <PageHeader title="Current assignments" />
      <DeliveryList />
    </>
  );
}
