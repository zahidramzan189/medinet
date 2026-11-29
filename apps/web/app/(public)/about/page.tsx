import type { Metadata } from "next";
import Image from "next/image";
import { ContentPage, Prose } from "@/components/layout/ContentPage";

export const metadata: Metadata = { title: "About MediNet" };

export default function About() {
  return (
    <ContentPage eyebrow="About MediNet" title="Building Pakistan's medicine availability network" intro="MediNet tells patients which verified pharmacy has their medicine in stock — before they leave home." art="/assets/doctors/doctor-female.svg">
      <Prose>
        <p>Every day, patients visit pharmacy after pharmacy looking for a single prescribed medicine. Pharmacies, meanwhile, hold stock that nobody nearby knows about. MediNet connects the two with live, pharmacist-maintained inventory.</p>
        <h2>What we do</h2>
        <ul>
          <li>Search across verified pharmacy inventories by brand, generic name or active ingredient.</li>
          <li>Show live stock status, price and distance — never estimated or fabricated availability.</li>
          <li>Let patients reserve units; pharmacists confirm, verify prescriptions and hand over.</li>
          <li>Give regulators and analysts aggregate signals about shortages and demand.</li>
        </ul>
        <h2>What we don&apos;t do</h2>
        <p>MediNet does not diagnose, prescribe or recommend treatment. Medicine alternatives are only shown when they share the same active ingredient, and a pharmacist must confirm any substitution.</p>
      </Prose>
      <Image src="/assets/pharmacy/interior.svg" alt="Illustration of a pharmacy interior with stocked shelves" width={600} height={400} className="mt-10 w-full rounded-3xl shadow-card" />
    </ContentPage>
  );
}
