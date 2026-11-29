"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { animate, useInView } from "framer-motion";
import { cn } from "@/lib/utils";

/** Moving aurora light (3 blurred blobs). Place inside a `relative overflow-hidden` dark section. */
export function Aurora({ className }: { className?: string }) {
  return <div className={cn("aurora", className)} aria-hidden><span /><span /><span /></div>;
}

/** Card whose border and surface light up under the cursor. */
export function Spotlight({ children, className, dark, as: Tag = "div" }: { children: React.ReactNode; className?: string; dark?: boolean; as?: "div" | "li" | "section" | "article" }) {
  const ref = useRef<HTMLElement>(null);
  const onMove = (e: React.PointerEvent) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`); el.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  const Comp = Tag as React.ElementType;
  return <Comp ref={ref} onPointerMove={onMove} className={cn("spotlight", dark && "spotlight-dark", className)}>{children}</Comp>;
}

/** Number that counts up the first time it scrolls into view. Non-numeric values render as-is. */
export function CountUp({ value, format = (n: number) => Math.round(n).toLocaleString(), duration = 1.6, className }: { value: number | null | undefined; format?: (n: number) => string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!inView || value == null) return;
    const c = animate(0, value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: setShown });
    return () => c.stop();
  }, [inView, value, duration]);
  return <span ref={ref} className={cn("num", className)}>{value == null ? "—" : format(shown)}</span>;
}

/** Infinite horizontal scroller; pauses on hover. */
export function Marquee({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("marquee overflow-hidden", className)}><div className="flex gap-3">{children}{children}</div></div>;
}

/** Headline whose words rise in one by one (single orchestrated page-load moment). */
export function WordReveal({ text, className, delay = 0.08, start = 0.1 }: { text: string; className?: string; delay?: number; start?: number }) {
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span className="word-reveal [perspective:600px]" aria-hidden>
        {text.split(" ").map((w, i, a) => <Fragment key={i}><span style={{ animationDelay: `${start + i * delay}s` }}>{w}</span>{i < a.length - 1 ? " " : ""}</Fragment>)}
      </span>
    </span>
  );
}

/** Small inline SVG sparkline (decorative trend line). */
export function Sparkline({ values, className, stroke = "#0E8A5F" }: { values: number[]; className?: string; stroke?: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values), min = Math.min(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 24 - 2}`).join(" ");
  const id = `sg${Math.round(values.reduce((a, b) => a + b, 0))}${values.length}`;
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={cn("h-8 w-full", className)} aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={stroke} stopOpacity=".25" /><stop offset="1" stopColor={stroke} stopOpacity="0" /></linearGradient></defs>
      <polygon points={`0,30 ${pts} 100,30`} fill={`url(#${id})`} />
      <polyline points={pts} fill="none" stroke={stroke} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="300" strokeDashoffset="300" style={{ animation: "draw 1.6s ease forwards" }} />
    </svg>
  );
}
