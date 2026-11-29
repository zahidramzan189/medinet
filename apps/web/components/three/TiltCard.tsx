"use client";
import { useRef } from "react";
import { cn } from "@/lib/utils";

/** Perspective tilt that follows the pointer (max ±8°). Children can use translateZ for depth. */
export function TiltCard({ children, className, max = 8 }: { children: React.ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current; if (!el || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1000px) rotateY(${x * max * 2}deg) rotateX(${-y * max * 2}deg)`;
  };
  const leave = () => { if (ref.current) ref.current.style.transform = "perspective(1000px) rotateY(-6deg) rotateX(4deg)"; };
  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={cn("tilt", className)} style={{ transform: "perspective(1000px) rotateY(-6deg) rotateX(4deg)" }}>
      {children}
    </div>
  );
}
