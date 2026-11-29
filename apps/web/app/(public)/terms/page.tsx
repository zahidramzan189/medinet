import type { Metadata } from "next";
import { ContentPage, Prose } from "@/components/layout/ContentPage";

export const metadata: Metadata = { title: "Terms and conditions" };

export default function Terms() {
  return (
    <ContentPage eyebrow="Legal" title="Terms and conditions" intro="Template for review by qualified counsel before launch.">
      <Prose>
        <h2>The service</h2>
        <p>MediNet is an information and reservation platform. Pharmacies are independently licensed businesses responsible for their stock, pricing and dispensing in accordance with the Drug Act 1976, DRAP regulations and provincial drug rules.</p>
        <h2>No medical advice</h2>
        <p>Nothing on MediNet is medical advice. Always follow the guidance of a qualified doctor or pharmacist.</p>
        <h2>Reservations</h2>
        <ul><li>A reservation is a request until the pharmacy confirms it.</li><li>Prescription-only medicines are dispensed only against a valid prescription checked by the pharmacist.</li><li>Unclaimed reservations expire and held stock is released.</li></ul>
        <h2>Pharmacy obligations</h2>
        <ul><li>Maintain a valid drug sale licence and a registered pharmacist in charge.</li><li>Keep inventory accurate and up to date; never list expired or unregistered products.</li></ul>
        <h2>Acceptable use</h2>
        <p>Do not misuse the platform, attempt unauthorised access, or post false information. We may suspend accounts that do.</p>
        <h2>Liability</h2>
        <p>Availability shown reflects pharmacy data at the time of the last update. MediNet is not liable for a pharmacy&apos;s acts or omissions.</p>
      </Prose>
    </ContentPage>
  );
}
