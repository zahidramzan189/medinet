"use client";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { AuthShell } from "../../AuthShell";
import { passwordSchema } from "../../schemas";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, PasswordInput, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { FormAlert, RegistrationSuccess, registrationError, rememberRegistration } from "@/features/account/RegisterOutcome";
import type { RegisterResult } from "@/types/api";
import { CITY_PRESETS } from "@/hooks/useLocation";
import { LocationCapture, type CapturedLocation } from "@/features/search/LocationCapture";

const phone = z.string().regex(/^\+?[0-9\- ]{7,20}$/, "Enter a valid phone");
const schema = z.object({
  full_name: z.string().min(2, "Required"), email: z.string().email("Enter a valid email"), phone: phone.or(z.literal("")), password: passwordSchema,
  pharmacy_name: z.string().min(2, "Required"), license_number: z.string().min(3, "Required"), drap_registration: z.string().optional(),
  pharmacist_in_charge: z.string().min(2, "Required"), pharmacist_registration_no: z.string().min(3, "Required"), pharmacy_phone: phone,
  address_line: z.string().min(5, "Enter the full address"), city: z.string().min(2, "Required"), province: z.string().min(2, "Required"),
  latitude: z.coerce.number({ invalid_type_error: "Set the pharmacy location on the map" }).min(-90).max(90).refine((v) => v !== 0, "Set the pharmacy location on the map"),
  longitude: z.coerce.number({ invalid_type_error: "Set the pharmacy location on the map" }).min(-180).max(180).refine((v) => v !== 0, "Set the pharmacy location on the map"), opening_hours: z.string().optional(),
  offers_delivery: z.boolean(), terms: z.literal(true, { errorMap: () => ({ message: "You must confirm" }) }),
});
const PROVINCES = ["Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan", "Islamabad Capital Territory", "Gilgit-Baltistan", "Azad Jammu and Kashmir"];

export default function PharmacyRegister() {
  const toast = useToast();
  const f = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { offers_delivery: false, phone: "" } });
  const e = f.formState.errors;
  const [pin, setPin] = useState<CapturedLocation | null>(null);
  const city = f.watch("city");
  const onPin = (l: CapturedLocation) => {
    setPin(l);
    f.setValue("latitude", l.lat, { shouldValidate: true }); f.setValue("longitude", l.lng, { shouldValidate: true });
    if (l.address && !f.getValues("address_line")) f.setValue("address_line", l.address, { shouldValidate: true });
    const c = CITY_PRESETS.find((x) => l.city && x.label.toLowerCase() === l.city.toLowerCase());
    if (c && !f.getValues("city")) { f.setValue("city", c.label, { shouldValidate: true }); if (c.province && !f.getValues("province")) f.setValue("province", c.province, { shouldValidate: true }); }
  };
  const [done, setDone] = useState<RegisterResult | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const submit = f.handleSubmit(async ({ terms: _t, ...v }) => {
    setServerError(null);
    try {
      const r = await api<RegisterResult>("/auth/register/pharmacy", { method: "POST", body: { ...v, phone: v.phone || null } });
      rememberRegistration(r);
      setDone(r);
      toast.success("Pharmacy account created");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const msg = registrationError(err, (field, message) => f.setError(field as keyof z.infer<typeof schema>, { message }));
      setServerError(msg);
      toast.error(new Error(msg));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
  if (done) return <AuthShell wide title="Check your email" subtitle="Your pharmacy account has been created."><RegistrationSuccess result={done} /></AuthShell>;
  return (
    <AuthShell wide title="Register your pharmacy" subtitle="Listing goes live after our team verifies your licence.">
      <form onSubmit={submit} className="space-y-8" noValidate>
        {serverError && <FormAlert message={serverError} />}
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-semibold">Owner account</legend>
          <Input label="Full name" {...f.register("full_name")} error={e.full_name?.message} />
          <Input label="Email" type="email" {...f.register("email")} error={e.email?.message} />
          <Input label="Mobile (optional)" {...f.register("phone")} error={e.phone?.message} />
          <PasswordInput autoComplete="new-password" {...f.register("password")} error={e.password?.message} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-semibold">Pharmacy & licensing</legend>
          <Input label="Pharmacy name" {...f.register("pharmacy_name")} error={e.pharmacy_name?.message} />
          <Input label="Drug sale licence no." {...f.register("license_number")} error={e.license_number?.message} />
          <Input label="Pharmacist in charge" {...f.register("pharmacist_in_charge")} error={e.pharmacist_in_charge?.message} />
          <Input label="Pharmacy Council registration no." {...f.register("pharmacist_registration_no")} error={e.pharmacist_registration_no?.message} />
          <Input label="DRAP registration (if any)" {...f.register("drap_registration")} />
          <Input label="Pharmacy phone" {...f.register("pharmacy_phone")} error={e.pharmacy_phone?.message} />
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-semibold">Location</legend>
          <div className="sm:col-span-2"><Input label="Street address" {...f.register("address_line")} error={e.address_line?.message} /></div>
          <Select label="City" placeholder="Select city" options={CITY_PRESETS.map((c) => ({ value: c.label, label: c.label }))} {...f.register("city", {
            onChange: (ev) => { const c = CITY_PRESETS.find((x) => x.label === ev.target.value); if (c?.province && !f.getValues("province")) f.setValue("province", c.province); },
          })} error={e.city?.message} />
          <Select label="Province" placeholder="Select province" options={PROVINCES.map((p) => ({ value: p, label: p }))} {...f.register("province")} error={e.province?.message} />
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium text-slate-700">Exact pharmacy location <span className="text-danger">*</span></p>
            <p className="mb-3 text-xs text-slate-500">Customers use this pin for distance and directions. Stand inside the pharmacy and press “Use my exact location”, or search and drag the pin onto the shop.</p>
            <LocationCapture value={pin} onChange={onPin} cityHint={city} />
            <input type="hidden" {...f.register("latitude")} /><input type="hidden" {...f.register("longitude")} />
            {(e.latitude || e.longitude) && <p className="mt-2 text-xs text-danger">{e.latitude?.message || e.longitude?.message}</p>}
          </div>
          <Input label="Opening hours" placeholder="09:00–23:00" {...f.register("opening_hours")} />
          <div className="flex items-end"><Checkbox label="We offer home delivery" {...f.register("offers_delivery")} /></div>
        </fieldset>
        <Checkbox label="I confirm the information is accurate and the pharmacy holds a valid licence." {...f.register("terms")} />
        {e.terms && <p className="text-xs text-danger">{e.terms.message}</p>}
        <Button type="submit" size="lg" className="w-full" loading={f.formState.isSubmitting}>Submit registration</Button>
      </form>
      <p className="mt-6 text-center text-sm text-navy-900/60">Already registered? <Link href="/login" className="font-semibold text-electric">Sign in</Link></p>
    </AuthShell>
  );
}
