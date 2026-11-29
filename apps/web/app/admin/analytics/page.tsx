"use client";
import { RegionalView, PredictionsView } from "@/features/analytics/views";
import { useState } from "react";
import { Tabs } from "@/components/ui/data";

export default function NetworkAnalytics() {
  const [t, setT] = useState<"regional" | "forecast">("regional");
  return <><Tabs value={t} onChange={setT} tabs={[{ value: "regional", label: "Regional availability" }, { value: "forecast", label: "Demand forecast" }]} />{t === "regional" ? <RegionalView /> : <PredictionsView />}</>;
}
