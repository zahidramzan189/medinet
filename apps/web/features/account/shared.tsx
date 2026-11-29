"use client";
/** Pages shared by every role: notifications, profile, account settings. */
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader, Pagination } from "@/components/ui/data";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Checkbox, Input, PasswordInput } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { LocationCapture, type CapturedLocation } from "@/features/search/LocationCapture";
import { useAuth } from "@/lib/auth";
import { cn, timeAgo } from "@/lib/utils";
import type { Notification, Page, User } from "@/types/api";

export function NotificationsView() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifications", page], queryFn: () => api<Page<Notification>>("/notifications", { query: { page } }) });
  const readAll = useMutation({ mutationFn: () => api("/notifications/read-all", { method: "POST" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["unread"] }); } });
  const read = (id: number) => api(`/notifications/${id}/read`, { method: "POST" }).then(() => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["unread"] }); });
  return (
    <>
      <PageHeader title="Notifications" subtitle="Reservation updates, stock alerts and system messages" actions={<Button variant="secondary" onClick={() => readAll.mutate()} loading={readAll.isPending}><CheckCheck className="h-4 w-4" />Mark all read</Button>} />
      {q.error ? <ErrorState error={q.error} retry={q.refetch} /> : q.isLoading ? <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div> :
        q.data!.items.length === 0 ? <div className="card"><EmptyState art="bell" title="You're all caught up" body="New updates will appear here." /></div> : (
          <ul className="space-y-2">
            {q.data!.items.map((n) => (
              <li key={n.id} className={cn("card flex gap-4 p-4", !n.read_at && "ring-1 ring-electric/25")}>
                <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", n.read_at ? "bg-navy-900/5 text-navy-900/40" : "bg-brand-gradient text-white")}><Bell className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-3"><p className="font-semibold">{n.title}</p><span className="shrink-0 text-xs text-navy-900/50">{timeAgo(n.created_at)}</span></div>
                  <p className="text-sm text-navy-900/70">{n.body}</p>
                  <div className="mt-2 flex gap-4 text-sm">
                    {n.link && <Link href={n.link} onClick={() => !n.read_at && read(n.id)} className="font-semibold text-electric hover:underline">Open</Link>}
                    {!n.read_at && <button onClick={() => read(n.id)} className="text-navy-900/50 hover:text-navy-900">Mark read</button>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      {q.data && <Pagination page={page} pageSize={q.data.page_size} total={q.data.total} onChange={setPage} />}
    </>
  );
}

const profileSchema = z.object({
  full_name: z.string().min(2, "Enter your name"), phone: z.string().regex(/^\+?[0-9\- ]{7,20}$/, "Enter a valid phone").or(z.literal("")),
  address_line: z.string().max(255).optional(), city: z.string().max(100).optional(), province: z.string().max(100).optional(),
});
type ProfileForm = z.infer<typeof profileSchema>;

export function ProfileView({ title = "Profile" }: { title?: string }) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const f = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), values: { full_name: user?.full_name || "", phone: user?.phone || "", address_line: user?.profile?.address_line || "", city: user?.profile?.city || "", province: user?.profile?.province || "" } });
  const save = f.handleSubmit(async (v) => {
    try { setUser(await api<User>("/auth/me", { method: "PATCH", body: { ...v, phone: v.phone || null } })); toast.success("Profile saved"); } catch (e) { toast.error(e); }
  });
  return (
    <>
      <PageHeader title={title} subtitle="Your personal details" />
      <Card className="max-w-2xl">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Input label="Full name" {...f.register("full_name")} error={f.formState.errors.full_name?.message} />
          <Input label="Email" value={user?.email || ""} disabled hint={user?.email_verified ? "Verified" : "Not verified yet"} />
          <Input label="Phone" {...f.register("phone")} error={f.formState.errors.phone?.message} />
          <Input label="City" {...f.register("city")} />
          <div className="sm:col-span-2"><Input label="Address" {...f.register("address_line")} /></div>
          <Input label="Province" {...f.register("province")} />
          <div className="flex items-end justify-end sm:col-span-2"><Button type="submit" loading={f.formState.isSubmitting}>Save changes</Button></div>
        </form>
      </Card>
    </>
  );
}

const pwSchema = z.object({
  current_password: z.string().min(1, "Required"),
  new_password: z.string().min(10, "At least 10 characters").regex(/[A-Z]/, "Add an uppercase letter").regex(/[a-z]/, "Add a lowercase letter").regex(/\d/, "Add a digit"),
  confirm: z.string(),
}).refine((d) => d.new_password === d.confirm, { path: ["confirm"], message: "Passwords do not match" });

function SavedLocationCard() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const p = user?.profile;
  const [pin, setPin] = useState<CapturedLocation | null>(p?.latitude != null && p?.longitude != null ? { lat: p.latitude, lng: p.longitude } : null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!pin) return;
    setSaving(true);
    try {
      const body: Record<string, unknown> = { latitude: pin.lat, longitude: pin.lng };
      if (pin.address) body.address_line = pin.address.slice(0, 255);
      if (pin.city) body.city = pin.city;
      if (pin.province) body.province = pin.province;
      setUser(await api<User>("/auth/me", { method: "PATCH", body }));
      try { localStorage.setItem("medinet.location", JSON.stringify({ lat: pin.lat, lng: pin.lng, label: pin.address || pin.city || "Saved location", source: "profile", city: pin.city, accuracy: pin.accuracy })); window.dispatchEvent(new Event("medinet:location")); } catch { /* ignore */ }
      toast.success("Location saved — nearby results now use this spot");
    } catch (e) { toast.error(e); } finally { setSaving(false); }
  };
  return (
    <Card title="My saved location">
      <p className="mb-3 text-sm text-slate-500">Used to sort pharmacies by distance and for delivery. {p?.address_line ? <>Currently: <b className="text-slate-700">{p.address_line}{p.city ? `, ${p.city}` : ""}</b></> : null}</p>
      <LocationCapture value={pin} onChange={setPin} cityHint={p?.city} height={260} />
      <Button className="mt-4" onClick={save} loading={saving} disabled={!pin}>Save location</Button>
    </Card>
  );
}

export function SettingsView({ allowDeactivate = true }: { allowDeactivate?: boolean }) {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const f = useForm<z.infer<typeof pwSchema>>({ resolver: zodResolver(pwSchema) });
  const change = f.handleSubmit(async ({ current_password, new_password }) => {
    try { await api("/auth/change-password", { method: "POST", body: { current_password, new_password } }); toast.success("Password changed"); f.reset(); } catch (e) { toast.error(e); }
  });
  const pref = async (k: "notification_email" | "notification_sms", v: boolean) => {
    try { setUser(await api<User>("/auth/me", { method: "PATCH", body: { [k]: v } })); toast.success("Preferences updated"); } catch (e) { toast.error(e); }
  };
  return (
    <>
      <PageHeader title="Account settings" subtitle="Security and notification preferences" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Change password">
          <form onSubmit={change} className="space-y-4" noValidate>
            <PasswordInput label="Current password" autoComplete="current-password" {...f.register("current_password")} error={f.formState.errors.current_password?.message} />
            <PasswordInput label="New password" autoComplete="new-password" {...f.register("new_password")} error={f.formState.errors.new_password?.message} />
            <PasswordInput label="Confirm new password" autoComplete="new-password" {...f.register("confirm")} error={f.formState.errors.confirm?.message} />
            <Button type="submit" loading={f.formState.isSubmitting}>Update password</Button>
          </form>
        </Card>
        {user?.role === "customer" && <div className="lg:col-span-2"><SavedLocationCard /></div>}
        <div className="space-y-6">
          <Card title="Notifications">
            <div className="space-y-3">
              <Checkbox label="Email notifications" checked={user?.profile?.notification_email ?? true} onChange={(e) => pref("notification_email", e.target.checked)} />
              <Checkbox label="SMS notifications (when SMS is configured)" checked={user?.profile?.notification_sms ?? false} onChange={(e) => pref("notification_sms", e.target.checked)} />
            </div>
          </Card>
          {allowDeactivate && (
            <Card title="Danger zone">
              <p className="mb-4 text-sm text-navy-900/60">Deactivating your account signs you out and hides your profile. Reservation records are kept as required for pharmacy compliance.</p>
              <Button variant="danger" onClick={() => setConfirm(true)}>Deactivate account</Button>
            </Card>
          )}
        </div>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} tone="danger" title="Deactivate account?" body="You will be signed out immediately." confirmLabel="Deactivate"
        onConfirm={async () => { try { await api("/users/me", { method: "DELETE" }); await logout(); } catch (e) { toast.error(e); } }} />
    </>
  );
}
