"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { AuthShell } from "../AuthShell";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { ROLE_HOME, useAuth } from "@/lib/auth";
import { CITY_PRESETS } from "@/hooks/useLocation";
import { LocationCapture, type CapturedLocation } from "@/features/search/LocationCapture";
import type { User } from "@/types/api";

type F = { city: string; address_line: string; gender: string; date_of_birth: string; latitude?: number; longitude?: number };

export default function ProfileSetup() {
  const { user, loading, setUser } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const f = useForm<F>({ defaultValues: { city: "", address_line: "", gender: "", date_of_birth: "" } });
  const [pin, setPin] = useState<CapturedLocation | null>(null);
  const onPin = (l: CapturedLocation) => {
    setPin(l); f.setValue("latitude", l.lat); f.setValue("longitude", l.lng);
    if (l.address && !f.getValues("address_line")) f.setValue("address_line", l.address);
    const c = CITY_PRESETS.find((x) => l.city && x.label.toLowerCase() === l.city.toLowerCase());
    if (c && !f.getValues("city")) f.setValue("city", c.label);
  };
  useEffect(() => { if (!loading && !user) router.replace("/login?next=/profile-setup"); }, [loading, user, router]);
  const submit = f.handleSubmit(async (v) => {
    if (!v.city) { f.setError("city", { message: "Choose your city" }); return; }
    const c = CITY_PRESETS.find((x) => x.label === v.city);
    try {
      const u = await api<User>("/auth/me", { method: "PATCH", body: { city: v.city, address_line: v.address_line || null, gender: v.gender || null, date_of_birth: v.date_of_birth || null,
        province: c?.province ?? null, latitude: v.latitude ?? c?.lat, longitude: v.longitude ?? c?.lng } });
      try { if (v.latitude != null && v.longitude != null) localStorage.setItem("medinet.location", JSON.stringify({ lat: v.latitude, lng: v.longitude, label: v.address_line || v.city, source: "profile", city: v.city })); } catch { /* ignore */ }
      setUser(u); toast.success("Profile saved"); router.replace(ROLE_HOME[u.role]);
    } catch (e) { toast.error(e); }
  });
  return (
    <AuthShell title="Complete your profile" subtitle="Your city helps us show nearby pharmacies first. You can change it any time." art="/assets/doctors/doctor-female.svg">
      <form onSubmit={submit} className="space-y-4">
        <Select label="City" placeholder="Choose city" options={CITY_PRESETS.map((c) => ({ value: c.label, label: c.label }))} {...f.register("city")} error={f.formState.errors.city?.message} />
        <Input label="Area / address (optional)" {...f.register("address_line")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Gender (optional)" placeholder="Prefer not to say" options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "other", label: "Other" }]} {...f.register("gender")} />
          <Input label="Date of birth (optional)" type="date" {...f.register("date_of_birth")} />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Your exact location <span className="font-normal text-slate-400">(recommended)</span></p>
          <LocationCapture value={pin} onChange={onPin} cityHint={f.watch("city")} height={240} />
        </div>
        <div className="flex gap-3 pt-2"><Button type="submit" size="lg" className="flex-1" loading={f.formState.isSubmitting}>Save and continue</Button>
          <Button type="button" variant="ghost" onClick={() => user && router.replace(ROLE_HOME[user.role])}>Skip</Button></div>
      </form>
    </AuthShell>
  );
}
