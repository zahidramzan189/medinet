import { Suspense } from "react";
import { PublicNav } from "@/components/layout/PublicNav";
import { Footer } from "@/components/layout/Footer";
import { SearchResultsView } from "@/features/search/SearchResultsView";

export const metadata = { title: "Search medicines" };

export default function PublicSearch() {
  return (
    <>
      <div className="bg-hero-navy pb-6"><PublicNav /></div>
      <main id="main" className="mx-auto max-w-7xl px-5 py-10"><Suspense><SearchResultsView basePath="/search" /></Suspense></main>
      <Footer />
    </>
  );
}
