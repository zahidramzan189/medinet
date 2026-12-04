"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, Bot, Boxes, CalendarCheck, MapPinned, PackageCheck, Search, ShieldCheck, Star, Store, Truck } from "lucide-react";
import { PublicNav } from "@/components/layout/PublicNav";
import { Footer } from "@/components/layout/Footer";
import { SearchBar } from "@/features/search/SearchBar";
import { SampleBadge, Skeleton } from "@/components/ui/feedback";
import { Aurora, CountUp, Marquee, Spotlight, WordReveal } from "@/components/fx";
import { NetworkGlobe } from "@/components/fx/NetworkGlobe";
import { Cross3D } from "@/components/three/Cross3D";
import { ChatDemo, MapDemo, ReservationDemo, SearchDemo, StockDemo } from "@/features/landing/Demos";
import { api } from "@/lib/api";
import { categoryIcon } from "@/lib/utils";
import type { Category, Pharmacy } from "@/types/api";

type Stats = { verified_pharmacies: number; cities: number; medicines: number; reservations_fulfilled: number; includes_sample_data: boolean };

const STEPS = [
  { icon: Search, title: "Search any medicine", body: "Brand, generic or ingredient — typos and Roman Urdu are fine. MediNet matches “augmentn” to Augmentin." },
  { icon: MapPinned, title: "See who has it, nearby", body: "Live stock, price and distance from licence-verified pharmacies, on a map that knows exactly where you are." },
  { icon: CalendarCheck, title: "Reserve in one tap", body: "Units are held for you. The pharmacist confirms, and checks your prescription where one is required." },
  { icon: PackageCheck, title: "Collect or get it delivered", body: "Show your reservation code at the counter, or track the rider to your door." },
];
const FALLBACK_CATS = ["Pain & fever", "Antibiotics", "Diabetes", "Cardiac care", "Respiratory", "Allergy", "Stomach & digestion", "Vitamins", "Skin care", "Children's health"];

/** Real data only: the most searched medicines on MediNet right now. Hidden when there's nothing yet. */
function TrendingCard({ items }: { items: { id: number; label: string }[] }) {
  const [i, setI] = useState(0);
  useEffect(() => { if (items.length < 2) return; const id = setInterval(() => setI((x) => (x + 1) % items.length), 2600); return () => clearInterval(id); }, [items.length]);
  if (!items.length) return null;
  const it = items[i % items.length];
  return (
    <div className="w-64 rounded-2xl border border-white/10 bg-navy-950/70 p-3.5 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center gap-1.5 text-[11px] text-white/50"><span className="relative flex h-2 w-2"><span className="ping-soft absolute inset-0 rounded-full bg-cyan-glow" /><span className="relative h-2 w-2 rounded-full bg-cyan-glow" /></span>Trending on MediNet</div>
      <AnimatePresence mode="wait">
        <motion.div key={it.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }} className="mt-2">
          <Link href={`/search?q=${encodeURIComponent(it.label)}`} className="text-sm font-semibold text-white hover:text-cyan-glow">{it.label}</Link>
          <p className="text-xs text-white/55">#{(i % items.length) + 1} most searched this week</p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function StoryStep({ s, i }: { s: (typeof STEPS)[number]; i: number }) {
  return (
    <motion.li initial={{ opacity: 0.4 }} whileInView={{ opacity: 1 }} viewport={{ margin: "-30% 0px -30% 0px" }} transition={{ duration: 0.4 }} className="relative pl-16">
      <span className="absolute left-0 top-0 grid h-11 w-11 place-items-center rounded-2xl border border-white/10 bg-navy-900 text-cyan-glow shadow-[0_0_30px_-6px_rgba(91,214,164,.6)]"><s.icon className="h-5 w-5" /></span>
      <p className="num text-sm text-cyan-glow">Step {i + 1}</p>
      <h3 className="mt-1 text-2xl font-semibold text-white">{s.title}</h3>
      <p className="mt-2 max-w-md text-white/60">{s.body}</p>
    </motion.li>
  );
}

export default function Landing() {
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => api<Stats>("/search/stats") });
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/medicines/categories") });
  const popular = useQuery({ queryKey: ["popular"], queryFn: () => api<{ id: number; label: string }[]>("/search/popular") });
  const featured = useQuery({ queryKey: ["featured"], queryFn: () => api<Pharmacy[]>("/pharmacies/featured") });
  const reviews = useQuery({ queryKey: ["testimonials"], queryFn: () => api<{ rating: number; comment: string; author: string; pharmacy: string }[]>("/search/testimonials") });

  const story = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: story, offset: ["start 60%", "end 60%"] });
  const line = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);
  const hero = useRef<HTMLElement>(null);
  const { scrollYProgress: heroP } = useScroll({ target: hero, offset: ["start start", "end start"] });
  const globeY = useTransform(heroP, [0, 1], [0, 120]);
  const globeScale = useTransform(heroP, [0, 1], [1, 0.85]);

  const catNames = cats.data?.length ? cats.data.map((c) => c.name) : FALLBACK_CATS;

  return (
    <div className="relative bg-[#050b14]">
      {/* ---------------- HERO ---------------- */}
      <section ref={hero} className="relative overflow-hidden text-white">
        <Aurora />
        <div className="grid-fade pointer-events-none absolute inset-0" />
        <PublicNav />
        <main id="main" className="relative z-10 mx-auto grid max-w-7xl items-center gap-6 px-5 pb-10 pt-6 lg:min-h-[calc(100vh-84px)] lg:grid-cols-[1.12fr_1fr] lg:pb-20">
          <div className="min-w-0">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-sm text-white/75 backdrop-blur">
              <span className="rounded-full bg-cyan-glow/15 px-2 py-0.5 text-xs font-semibold text-cyan-glow">Live</span>
              {stats.data?.verified_pharmacies ? <><CountUp value={stats.data.verified_pharmacies} className="font-semibold text-white" />&nbsp;licence-verified pharmacies</> : "Licence-verified pharmacies across Pakistan"}
            </motion.div>
            <h1 className="mt-6 text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[56px] xl:text-[60px]">
              <WordReveal text="Every pharmacy shelf," className="block text-white" />
              <WordReveal text="one search away." start={0.45} className="text-aurora block" />
            </h1>
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.6 }} className="mt-6 max-w-xl text-lg leading-relaxed text-white/65">
              MediNet shows which nearby pharmacy has your medicine in stock right now — with the price, the distance and a one-tap reservation.
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05, duration: 0.6 }} className="mt-8 max-w-2xl">
              <SearchBar large dark basePath="/search" />
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-white/50">
                <span>Popular</span>
                {(popular.data?.length ? popular.data.slice(0, 5).map((p) => p.label) : ["Panadol", "Augmentin", "Risek", "Brufen", "Ventolin"]).map((label) => (
                  <Link key={label} href={`/search?q=${encodeURIComponent(label)}`} className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-white/75 transition hover:border-cyan-glow/50 hover:bg-cyan-glow/10 hover:text-white">{label}</Link>
                ))}
              </div>
            </motion.div>
            <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }} className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/55">
              <li className="inline-flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-cyan-glow" />Licence-verified pharmacies</li>
              <li className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-cyan-glow" />Pharmacist-checked prescriptions</li>
              <li className="inline-flex items-center gap-2"><Truck className="h-4 w-4 text-cyan-glow" />Pickup or home delivery</li>
            </motion.ul>
          </div>

          <motion.div style={{ y: globeY, scale: globeScale }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative mx-auto aspect-square w-full max-w-[640px]">
            <NetworkGlobe dots={2200} />
            {!!popular.data?.length && <div className="float-y absolute left-0 top-[12%] hidden sm:block"><TrendingCard items={popular.data.slice(0, 6)} /></div>}
            {!!stats.data?.cities && (
              <div className="float-y absolute bottom-[10%] right-0 hidden rounded-2xl border border-white/10 bg-navy-950/70 p-3.5 shadow-2xl backdrop-blur-xl sm:block" style={{ animationDelay: "1.5s" }}>
                <p className="text-[11px] text-white/50">Cities on the network</p>
                <p className="mt-1 text-2xl font-semibold text-white"><CountUp value={stats.data.cities} /></p>
              </div>
            )}
          </motion.div>
        </main>
      </section>

      {/* ---------------- MARQUEE ---------------- */}
      <section className="relative border-y border-white/5 bg-[#060e19] py-5" aria-label="Medicine categories">
        <Marquee>
          {catNames.map((n) => (
            <Link key={n} href={`/search?q=${encodeURIComponent(n)}`} className="whitespace-nowrap rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-white/60 transition hover:border-cyan-glow/40 hover:text-white">{n}</Link>
          ))}
        </Marquee>
      </section>

      {/* ---------------- STATS ---------------- */}
      {(stats.isLoading || !!stats.data?.verified_pharmacies) && <section className="relative mx-auto max-w-7xl px-5 py-20">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 md:grid-cols-4">
          {([["Verified pharmacies", stats.data?.verified_pharmacies], ["Cities covered", stats.data?.cities], ["Medicines in catalogue", stats.data?.medicines], ["Reservations fulfilled", stats.data?.reservations_fulfilled]] as const).map(([l, v]) => (
            <Spotlight key={l} dark className="bg-[#07111d] px-7 py-8">
              {stats.isLoading ? <Skeleton className="h-10 w-20 bg-white/10" /> : <p className="font-display text-4xl font-semibold tracking-tight text-white sm:text-5xl"><CountUp value={v ?? null} /></p>}
              <p className="mt-2 text-sm text-white/50">{l}</p>
            </Spotlight>
          ))}
        </div>
      </section>}

      {/* ---------------- BENTO ---------------- */}
      <section className="relative mx-auto max-w-7xl px-5 pb-24">
        <div className="max-w-2xl">
          <h2 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">One network, from the prescription to the counter.</h2>
          <p className="mt-4 text-lg text-white/55">Patients find stock in seconds. Pharmacies sell what&apos;s on their shelves. Administrators keep every listing honest.</p>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-6 [&>*]:min-w-0">
          <Spotlight dark className="rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 md:col-span-4">
            <div className="flex items-center gap-2 text-sm text-cyan-glow"><Search className="h-4 w-4" />Smart search</div>
            <h3 className="mt-2 text-xl font-semibold text-white">Live stock and prices, sorted by distance</h3>
            <p className="mt-1 text-xs text-white/35">Example</p>
            <div className="mt-5"><SearchDemo /></div>
          </Spotlight>
          <Spotlight dark className="rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 md:col-span-2">
            <div className="flex items-center gap-2 text-sm text-cyan-glow"><MapPinned className="h-4 w-4" />Precise location</div>
            <h3 className="mt-2 text-xl font-semibold text-white">GPS to the metre</h3>
            <div className="mt-5"><MapDemo /></div>
          </Spotlight>
          <Spotlight dark className="rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 md:col-span-3">
            <div className="flex items-center gap-2 text-sm text-cyan-glow"><CalendarCheck className="h-4 w-4" />Reservations</div>
            <h3 className="mt-2 text-xl font-semibold text-white">Held for you, tracked to collection</h3>
            <div className="mt-6"><ReservationDemo /></div>
          </Spotlight>
          <Spotlight dark className="rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 md:col-span-3">
            <div className="flex items-center gap-2 text-sm text-cyan-glow"><Bot className="h-4 w-4" />AI assistant</div>
            <h3 className="mt-2 text-xl font-semibold text-white">Answers with real stock — never with a diagnosis</h3>
            <p className="mt-1 text-xs text-white/35">Example</p>
            <div className="mt-4"><ChatDemo /></div>
          </Spotlight>
          <Spotlight dark className="rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 md:col-span-3">
            <div className="flex items-center gap-2 text-sm text-cyan-glow"><Boxes className="h-4 w-4" />For pharmacies</div>
            <h3 className="mt-2 text-xl font-semibold text-white">Inventory, batches and expiry alerts</h3>
            <div className="mt-6"><StockDemo /></div>
          </Spotlight>
          <Spotlight dark className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 md:col-span-3">
            <div className="flex items-center gap-2 text-sm text-cyan-glow"><BadgeCheck className="h-4 w-4" />Trust</div>
            <h3 className="mt-2 max-w-xs text-xl font-semibold text-white">Every listing is a licence-verified pharmacy</h3>
            <p className="mt-2 max-w-xs text-sm text-white/55">Drug sale licence and pharmacist registration are reviewed by our team before any stock goes live.</p>
            <div className="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2"><Cross3D size={105} /></div>
          </Spotlight>
        </div>
      </section>

      {/* ---------------- SCROLL STORY ---------------- */}
      <section className="relative overflow-hidden border-y border-white/5 bg-[#060e19] py-24">
        <Aurora className="opacity-50" />
        <div className="relative mx-auto grid max-w-7xl gap-14 px-5 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <h2 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">From search to pickup in four steps.</h2>
            <p className="mt-4 max-w-md text-lg text-white/55">No more calling five chemists or walking between shops. One search tells you where to go.</p>
            <Link href="/how-it-works" className="mt-8 inline-flex items-center gap-2 font-semibold text-cyan-glow hover:text-white">See the full walkthrough<ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div ref={story} className="relative">
            <div className="absolute bottom-0 left-[21px] top-0 w-px bg-white/10" />
            <motion.div style={{ height: line }} className="absolute left-[21px] top-0 w-px bg-gradient-to-b from-cyan-glow to-electric shadow-[0_0_12px_rgba(91,214,164,.8)]" />
            <ol className="space-y-24 py-4">{STEPS.map((s, i) => <StoryStep key={s.title} s={s} i={i} />)}</ol>
          </div>
        </div>
      </section>

      {/* ---------------- LIGHT CONTENT ---------------- */}
      <div className="rounded-t-[2.5rem] bg-ice-50">
        <section className="mx-auto max-w-7xl px-5 py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-4xl font-semibold tracking-tight">Browse by category</h2>
            <Link href="/search" className="inline-flex items-center gap-1.5 font-semibold text-electric">Search everything<ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(cats.data || []).map((c) => (
              <Spotlight key={c.id} className="rounded-2xl">
                <Link href={`/search?q=${encodeURIComponent(c.name)}&category_id=${c.id}`} className="group flex h-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
                                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-electric-100/60 transition group-hover:scale-110"><Image src={categoryIcon(c)} alt="" width={28} height={28} /></span>
                  <span className="text-sm font-semibold">{c.name}</span>
                </Link>
              </Spotlight>
            ))}
            {cats.isLoading && Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-4xl font-semibold tracking-tight">Verified pharmacies on MediNet</h2>
            <Link href="/customer/pharmacies" className="inline-flex items-center gap-1.5 font-semibold text-electric">Open the map<ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {featured.isLoading && [1, 2, 3].map((i) => <Skeleton key={i} className="h-72" />)}
            {featured.data?.length === 0 && <p className="text-slate-500">Pharmacies appear here once they are verified.</p>}
            {featured.data?.slice(0, 3).map((p) => (
              <Spotlight key={p.id} className="rounded-3xl">
                <Link href={`/customer/pharmacies/${p.id}`} className="group block overflow-hidden rounded-3xl border border-slate-200 bg-white transition hover:-translate-y-1 hover:shadow-lift">
                  <div className="relative h-44 overflow-hidden">
                    <Image src={p.image_url || "/assets/pharmacy/storefront-1.svg"} alt={`Illustration for ${p.name}`} width={600} height={400} className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-emerald-700 backdrop-blur"><BadgeCheck className="h-3.5 w-3.5" />Verified</span>
                  </div>
                  <div className="p-5">
                    <div className="flex items-center gap-2"><h3 className="font-semibold">{p.name}</h3>{p.is_sample_data && <SampleBadge />}</div>
                    <p className="mt-1 text-sm text-slate-500">{p.address_line}, {p.city}</p>
                    <p className="mt-3 flex items-center gap-3 text-sm text-slate-600">
                      {p.rating && <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 fill-amber-400 text-amber-400" />{p.rating}</span>}
                      {p.offers_delivery && <span className="inline-flex items-center gap-1"><Truck className="h-4 w-4" />Delivery</span>}
                      {p.is_24_hours && <span>Open 24h</span>}
                    </p>
                  </div>
                </Link>
              </Spotlight>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-24">
          <h2 className="text-4xl font-semibold tracking-tight">What customers say</h2>
          {reviews.data?.length ? (
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {reviews.data.slice(0, 3).map((r, i) => (
                <motion.figure key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className="card p-7">
                  <div className="flex gap-0.5">{Array.from({ length: r.rating }).map((_, j) => <Star key={j} className="h-4 w-4 fill-amber-400 text-amber-400" />)}</div>
                  <blockquote className="mt-4 text-lg leading-relaxed text-navy-900/85">“{r.comment}”</blockquote>
                  <figcaption className="mt-5 text-sm text-slate-500">{r.author} · reviewed {r.pharmacy}</figcaption>
                </motion.figure>
              ))}
            </div>
          ) : <p className="mt-4 text-slate-500">Verified customer reviews appear here after reservations are collected.</p>}
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-24">
          <div className="beam relative overflow-hidden rounded-[2rem] bg-[#07111d] p-10 text-white sm:p-14">
            <Aurora className="opacity-70" />
            <div className="relative grid items-center gap-10 md:grid-cols-[1.4fr_1fr]">
              <div>
                <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">Own a pharmacy? Get found by people already searching for your stock.</h2>
                <p className="mt-4 max-w-xl text-lg text-white/60">List for free. Manage inventory, batches and reservations from one dashboard. Your listing goes live after our team verifies your drug sale licence.</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link href="/register/pharmacy" className="btn-shine btn-glow inline-flex h-12 items-center gap-2 rounded-xl bg-gradient-to-b from-[#16b37b] to-electric px-6 font-semibold text-white"><Store className="h-5 w-5" />Register your pharmacy</Link>
                  <Link href="/how-it-works" className="inline-flex h-12 items-center rounded-xl border border-white/15 px-6 font-semibold text-white hover:bg-white/5">How listing works</Link>
                </div>
              </div>
              <div className="hidden justify-center md:flex"><Cross3D size={190} /></div>
            </div>
          </div>
        </section>
      </div>
      <Footer />
    </div>
  );
}
