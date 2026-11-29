import type { Metadata } from "next";
import { ContentPage } from "@/components/layout/ContentPage";
import { LinkButton } from "@/components/ui/button";

export const metadata: Metadata = { title: "How it works" };

const CUSTOMER = [
  ["Search", "Enter a medicine name. Our search understands brands, generics, ingredients and common misspellings."],
  ["Choose a pharmacy", "Compare verified pharmacies by distance, price and live stock. Share your location only if you want to."],
  ["Reserve", "Pick a quantity and reserve. Prescription medicines need a valid prescription, checked by the pharmacist."],
  ["Collect", "Show your reservation code at the counter within the hold window. Unclaimed holds are released automatically."],
];
const PHARMACY = [
  ["Register & verify", "Submit your drug sale licence and pharmacist registration. Our team verifies them before you go live."],
  ["Manage inventory", "Track batches, expiry dates and prices. Expired batches are excluded from available stock automatically."],
  ["Process reservations", "Accept or reject requests, verify prescriptions and mark collection — stock updates transactionally."],
];

function Steps({ items }: { items: string[][] }) {
  return (
    <ol className="mt-6 space-y-4">
      {items.map(([t, b], i) => (
        <li key={t} className="card flex gap-4 p-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-gradient font-bold text-white">{i + 1}</span>
          <div><h3 className="font-semibold">{t}</h3><p className="mt-1 text-sm text-navy-900/70">{b}</p></div>
        </li>
      ))}
    </ol>
  );
}

export default function HowItWorks() {
  return (
    <ContentPage eyebrow="How it works" title="Simple for patients. Powerful for pharmacies." art="/assets/illustrations/stethoscope.svg">
      <h2 className="text-2xl font-bold">For patients</h2>
      <Steps items={CUSTOMER} />
      <div className="my-12 rounded-2xl border-l-4 border-electric bg-electric-100/50 p-6">
        <p className="text-lg text-navy-900">Pharmacists stay in control: nothing is dispensed without their confirmation.</p>
      </div>
      <h2 className="text-2xl font-bold">For pharmacies</h2>
      <Steps items={PHARMACY} />
      <div className="mt-10 flex gap-3"><LinkButton href="/register">Create an account</LinkButton><LinkButton href="/register/pharmacy" variant="secondary">Register a pharmacy</LinkButton></div>
    </ContentPage>
  );
}
