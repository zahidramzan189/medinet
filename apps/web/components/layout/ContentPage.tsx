import { Cross3D } from "@/components/three/Cross3D";
import { PublicNav } from "./PublicNav";
import { Footer } from "./Footer";

/** Shared shell for informational public pages. */
export function ContentPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: string; art?: string; children: React.ReactNode }) {
  return (
    <>
      <div className="relative overflow-hidden bg-hero-navy">
        <PublicNav />
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 pb-16 pt-6 md:grid-cols-[1fr_auto]">
          <div>
            <p className="text-sm font-semibold text-cyan-glow">{eyebrow}</p>
            <h1 className="mt-3 max-w-3xl text-4xl font-semibold text-white sm:text-5xl">{title}</h1>
            {intro && <p className="mt-4 max-w-2xl text-lg text-white/70">{intro}</p>}
          </div>
          <div className="hidden md:block"><Cross3D size={110} /></div>
        </div>
      </div>
      <main id="main" className="mx-auto max-w-4xl px-5 py-14">{children}</main>
      <Footer />
    </>
  );
}

export function Prose({ children }: { children: React.ReactNode }) {
  return <div className="space-y-5 text-navy-900/80 [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-navy-900 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">{children}</div>;
}
