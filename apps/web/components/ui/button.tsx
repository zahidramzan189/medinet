import { forwardRef } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const variants = {
  primary: "btn-shine bg-gradient-to-b from-[#16b37b] to-electric text-white shadow-[0_1px_0_rgba(255,255,255,.25)_inset,0_8px_20px_-8px_rgba(14,138,95,.7)] hover:brightness-110 active:translate-y-px",
  secondary: "bg-white text-navy-900 border border-slate-200 shadow-sm hover:border-slate-300 hover:bg-slate-50",
  dark: "bg-navy-900 text-white hover:bg-navy-800",
  ghost: "text-navy-900/70 hover:bg-navy-900/5 hover:text-navy-900",
  danger: "bg-danger text-white hover:bg-red-600",
  success: "bg-success text-white hover:bg-emerald-600",
  outlineLight: "border border-white/25 text-white hover:bg-white/10",
};
const sizes = { sm: "h-9 px-3 text-sm", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-[15px]" };

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; size?: keyof typeof sizes; loading?: boolean };

export const Button = forwardRef<HTMLButtonElement, Props>(function Button({ className, variant = "primary", size = "md", loading, children, disabled, ...p }, ref) {
  return (
    <button ref={ref} disabled={disabled || loading}
      className={cn("inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none", variants[variant], sizes[size], className)} {...p}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{children}
    </button>
  );
});

export function LinkButton({ href, variant = "primary", size = "md", className, children }: { href: string; variant?: keyof typeof variants; size?: keyof typeof sizes; className?: string; children: React.ReactNode }) {
  return <Link href={href} className={cn("inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200", variants[variant], sizes[size], className)}>{children}</Link>;
}
