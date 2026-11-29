import type { Metadata } from "next";
import { ContentPage } from "@/components/layout/ContentPage";

export const metadata: Metadata = { title: "FAQ" };

const FAQ: [string, string][] = [
  ["Is the stock information real?", "Yes. Availability comes from each pharmacy's own inventory in MediNet, with the time of the last update shown. Sample data used during development is clearly labelled."],
  ["Do I need an account to search?", "No. You can search and compare without signing in. You need a verified account to reserve."],
  ["How long is a reservation held?", "By default 24 hours from confirmation (set by the administrator). If you don't collect in time, it expires and the stock is released."],
  ["Can I reserve prescription medicines?", "Yes, but the pharmacist must check a valid prescription before handing them over. You can upload it on the reservation page."],
  ["Does MediNet recommend medicines?", "No. We never diagnose or prescribe. 'Alternatives' only lists products with the same active ingredient, and a pharmacist must confirm any substitution."],
  ["Do you track my location?", "Only if you press 'Use my location', and only to sort pharmacies by distance. You can always choose a city manually instead."],
  ["How are pharmacies verified?", "Pharmacies upload their drug sale licence and pharmacist registration. An administrator reviews the documents before the pharmacy can appear in search."],
  ["How do I list my pharmacy?", "Register as a pharmacy, upload your documents, and add inventory. You'll go live once approved."],
];

export default function Faq() {
  return (
    <ContentPage eyebrow="FAQ" title="Frequently asked questions" art="/assets/illustrations/capsule-3d.svg">
      <div className="space-y-3">
        {FAQ.map(([q, a]) => (
          <details key={q} className="card group p-5 open:shadow-lift">
            <summary className="cursor-pointer list-none font-semibold marker:hidden">{q}<span className="float-right text-electric transition group-open:rotate-45">+</span></summary>
            <p className="mt-3 text-sm text-navy-900/70">{a}</p>
          </details>
        ))}
      </div>
    </ContentPage>
  );
}
