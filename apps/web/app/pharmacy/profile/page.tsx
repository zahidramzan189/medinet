"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { SampleBadge, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { Checkbox, Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PharmacyMap } from "@/components/map/PharmacyMap";
import { api } from "@/lib/api";
import type { Pharmacy } from "@/types/api";
import { useMyPharmacy } from "../usePharmacy";
import { LocationCapture, type CapturedLocation } from "@/features/search/LocationCapture";

type F = Pick<Pharmacy, "name" | "phone" | "address_line" | "city" | "province" | "latitude" | "longitude" | "opening_hours" | "is_24_hours" | "offers_delivery"> & { email: string };

export default function PharmacyProfile() {
  const p = useMyPharmacy();
  const toast = useToast();
  const f = useForm<F>();
  const [pin, setPin] = useState<CapturedLocation | null>(null);
  useEffect(() => {
    if (!p.data) return;
    f.reset({ ...p.data, email: p.data.email || "", opening_hours: p.data.opening_hours || "" });
    setPin({ lat: p.data.latitude, lng: p.data.longitude });
  }, [p.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!p.data) return <Skeleton className="h-96" />;
  const save = f.handleSubmit(async (v) => {
    try { await api("/pharmacies/me/profile", { method: "PATCH", body: { ...v, latitude: Number(v.latitude), longitude: Number(v.longitude), email: v.email || null } }); toast.success("Pharmacy profile updated"); p.refetch(); } catch (e) { toast.error(e); }
  });
  return (
    <>
      <PageHeader title="Pharmacy profile" subtitle="Licensing details are fixed after registration; contact support to change them." actions={<StatusBadge status={p.data.status} />} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <Input label="Pharmacy name" {...f.register("name", { required: true })} />
            <Input label="Phone" {...f.register("phone", { required: true })} />
            <Input label="Public email" type="email" {...f.register("email")} />
            <Input label="Opening hours" {...f.register("opening_hours")} />
            <div className="sm:col-span-2"><Input label="Address" {...f.register("address_line", { required: true })} /></div>
            <Input label="City" {...f.register("city")} /><Input label="Province" {...f.register("province")} />
            <div className="sm:col-span-2">
              <p className="mb-2 text-sm font-medium text-slate-700">Exact location on map</p>
              <LocationCapture value={pin} cityHint={f.watch("city")} onChange={(l) => { setPin(l); f.setValue("latitude", l.lat, { shouldDirty: true }); f.setValue("longitude", l.lng, { shouldDirty: true }); }} />
              <input type="hidden" {...f.register("latitude")} /><input type="hidden" {...f.register("longitude")} />
            </div>
            <Checkbox label="Open 24 hours" {...f.register("is_24_hours")} /><Checkbox label="Offers home delivery" {...f.register("offers_delivery")} />
            <div className="sm:col-span-2"><Button type="submit" loading={f.formState.isSubmitting}>Save profile</Button></div>
          </form>
        </Card>
        <div className="space-y-6">
          <Card><Image src={p.data.image_url || "/assets/pharmacy/interior.svg"} alt="Pharmacy illustration" width={600} height={400} className="rounded-xl" />
            <dl className="mt-4 space-y-1 text-sm"><div className="flex justify-between"><dt className="text-navy-900/60">Licence</dt><dd className="font-mono">{p.data.license_number}</dd></div>
              <div className="flex justify-between"><dt className="text-navy-900/60">Pharmacist in charge</dt><dd>{p.data.pharmacist_in_charge}</dd></div>{p.data.is_sample_data && <SampleBadge />}</dl></Card>
          <Card title="Map preview"><PharmacyMap pharmacies={[p.data]} height={220} /></Card>
        </div>
      </div>
    </>
  );
}
