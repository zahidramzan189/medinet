"use client";
import { NetworkGlobe } from "@/components/fx/NetworkGlobe";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bell, ClipboardList, Search, Store } from "lucide-react";
import { Card, StatCard } from "@/components/ui/data";
import { EmptyState, SampleBadge, Skeleton } from "@/components/ui/feedback";
import { PharmacyMap } from "@/components/map/PharmacyMap";
import { SearchBar } from "@/features/search/SearchBar";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { km, timeAgo } from "@/lib/utils";
import type { Notification, Page, Pharmacy } from "@/types/api";

type Dash = { total_searches: number; active_reservations: number; saved_pharmacies: number; unread_notifications: number; recent_activity: { type: string; label: string; at: string; href: string }[] };

export default function CustomerDashboard() {
  const { user } = useAuth();
  const d = useQuery({ queryKey: ["customer-dash"], queryFn: () => api<Dash>("/users/me/dashboard") });
  const lat = user?.profile?.latitude, lng = user?.profile?.longitude;
  const near = useQuery({ queryKey: ["near", lat, lng, user?.profile?.city], queryFn: () => api<Pharmacy[]>("/pharmacies", { query: lat != null && lng != null ? { lat, lng, radius_km: 15, limit: 6 } : { city: user?.profile?.city, limit: 6 } }) });
  const notes = useQuery({ queryKey: ["notifications", "dash"], queryFn: () => api<Page<Notification>>("/notifications", { query: { page_size: 4 } }) });

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-hero-navy p-8 sm:p-10 min-h-[220px] [&>:not([aria-hidden])]:relative [&>:not([aria-hidden])]:z-10 text-white">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 hidden h-[420px] w-[420px] opacity-90 md:block"><NetworkGlobe dots={900} /></div>
        <div className="relative z-10 max-w-xl">
          <p className="text-sm text-cyan-glow">Welcome back</p>
          <h1 className="mt-1 text-3xl font-bold">Hello, {user?.full_name.split(" ")[0]}</h1>
          <p className="mt-2 text-white/70">What medicine are you looking for today?</p>
          <div className="mt-6"><SearchBar dark /></div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total searches" value={d.data?.total_searches ?? 0} icon={Search} loading={d.isLoading} />
        <StatCard label="Active reservations" value={d.data?.active_reservations ?? 0} icon={ClipboardList} tone="cyan" loading={d.isLoading} />
        <StatCard label="Saved pharmacies" value={d.data?.saved_pharmacies ?? 0} icon={Store} tone="green" loading={d.isLoading} />
        <StatCard label="Unread notifications" value={d.data?.unread_notifications ?? 0} icon={Bell} tone="amber" loading={d.isLoading} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card title="Nearby pharmacies" action={<Link href="/customer/pharmacies" className="text-sm font-semibold text-electric">Open map</Link>}>
          {near.isLoading ? <Skeleton className="h-72" /> : near.data?.length ? (
            <>
              <PharmacyMap pharmacies={near.data} user={lat != null && lng != null ? { lat, lng } : null} height={260} />
              <ul className="mt-4 divide-y divide-navy-900/5">
                {near.data.slice(0, 4).map((p) => (
                  <li key={p.id}><Link href={`/customer/pharmacies/${p.id}`} className="flex items-center justify-between py-2.5 text-sm hover:text-electric">
                    <span className="flex items-center gap-2 font-medium">{p.name}{p.is_sample_data && <SampleBadge />}</span><span className="text-navy-900/50">{p.distance_km != null ? km(p.distance_km) : p.city}</span></Link></li>
                ))}
              </ul>
            </>
          ) : <EmptyState title="No pharmacies found nearby" body="Set your city in your profile or browse the map." action={<Link href="/customer/profile" className="font-semibold text-electric">Update profile</Link>} />}
        </Card>
        <div className="space-y-6">
          <Card title="Recent activity">
            {d.isLoading ? <Skeleton className="h-40" /> : d.data?.recent_activity.length ? (
              <ul className="space-y-3">{d.data.recent_activity.map((a, i) => (
                <li key={i}><Link href={a.href} className="flex justify-between gap-3 text-sm hover:text-electric"><span className="truncate">{a.label}</span><span className="shrink-0 text-xs text-navy-900/50">{timeAgo(a.at)}</span></Link></li>
              ))}</ul>
            ) : <p className="text-sm text-navy-900/60">Your searches and reservations will show here.</p>}
          </Card>
          <Card title="Notifications" action={<Link href="/customer/notifications" className="text-sm font-semibold text-electric">View all</Link>}>
            {notes.data?.items.length ? <ul className="space-y-3">{notes.data.items.map((n) => <li key={n.id} className="text-sm"><p className="font-medium">{n.title}</p><p className="text-navy-900/60">{n.body}</p></li>)}</ul>
              : <p className="text-sm text-navy-900/60">No notifications yet.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
