import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ dark, href = "/", className }: { dark?: boolean; href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5", className)} aria-label="MediNet home">
      <LogoMark />
      <span className={cn("font-display text-[19px] font-semibold tracking-tight", dark ? "text-white" : "text-navy-900")}>MediNet</span>
    </Link>
  );
}

/** The pharmacy cross, drawn as a crisp vector so it scales from favicon to hero. */
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0E8A5F" />
      <path d="M12.5 6.5h7v6h6v7h-6v6h-7v-6h-6v-7h6z" fill="#fff" />
      <path d="M12.5 6.5h7v6h6v7h-6v6h-7v-6h-6v-7h6z" fill="url(#lm)" opacity=".35" />
      <defs><linearGradient id="lm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#5BD6A4" /></linearGradient></defs>
    </svg>
  );
}

/** next/image wrapper with a fallback asset if the source fails to load. */
export function Illustration({ src, alt, width, height, className, priority, fallback = "/assets/illustrations/capsule-3d.svg" }: {
  src: string; alt: string; width: number; height: number; className?: string; priority?: boolean; fallback?: string;
}) {
  return (
    <Image src={src} alt={alt} width={width} height={height} className={className} priority={priority}
      onError={(e) => { const t = e.currentTarget as HTMLImageElement; if (!t.src.endsWith(fallback)) t.src = fallback; }} />
  );
}
