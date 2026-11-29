"use client";
import { useState } from "react";
import { PageHeader, Tabs } from "@/components/ui/data";
import { PharmacyTable } from "../PharmacyTable";

export default function Pharmacies() {
  const [s, setS] = useState("");
  return (<><PageHeader title="Pharmacy management" />
    <Tabs value={s} onChange={setS} tabs={[{ value: "", label: "All" }, { value: "approved", label: "Approved" }, { value: "pending", label: "Pending" }, { value: "rejected", label: "Rejected" }, { value: "suspended", label: "Suspended" }]} />
    <PharmacyTable key={s} status={s || undefined} /></>);
}
