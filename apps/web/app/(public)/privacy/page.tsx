import type { Metadata } from "next";
import { ContentPage, Prose } from "@/components/layout/ContentPage";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Privacy() {
  return (
    <ContentPage eyebrow="Legal" title="Privacy policy" intro="Template for review by qualified counsel before launch.">
      <Prose>
        <p>This policy explains what MediNet collects, why, and your choices. It is written to align with the Prevention of Electronic Crimes Act 2016 and applicable Pakistani data-protection guidance; it must be reviewed by a lawyer for your deployment.</p>
        <h2>What we collect</h2>
        <ul><li>Account details: name, email, phone, password (stored only as an Argon2 hash).</li><li>Reservations and, where required, prescription images you upload.</li><li>Search queries, to improve search and understand medicine demand in aggregate.</li><li>Approximate location, only when you choose to share it.</li></ul>
        <h2>How we use it</h2>
        <ul><li>To show availability, process reservations and notify you.</li><li>To produce anonymised, aggregate analytics on demand and shortages.</li><li>To keep the platform secure (audit logs, abuse prevention).</li></ul>
        <h2>Sharing</h2>
        <p>Pharmacies see only the details needed to fulfil your reservation. We do not sell personal data.</p>
        <h2>Your rights</h2>
        <p>You may access, correct or deactivate your account from Settings, or contact support to request deletion, subject to records pharmacies must legally keep.</p>
        <h2>Security</h2>
        <p>Data is encrypted in transit, access is role-restricted and audited, and uploaded files are stored outside the public web root.</p>
      </Prose>
    </ContentPage>
  );
}
