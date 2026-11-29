import { AlertTriangle, Bell, Inbox, Loader2, SearchX } from "lucide-react";
import { cn, titleCase } from "@/lib/utils";

const tones = {
  blue: "bg-info-100 text-info", green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700", gray: "bg-navy-900/5 text-navy-900/70", cyan: "bg-electric-100 text-electric-600", navy: "bg-navy-900 text-white",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "gray", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone], className)}>{children}</span>;
}

const STATUS_TONE: Record<string, Tone> = {
  pending: "amber", confirmed: "blue", ready_for_collection: "cyan", collected: "green", rejected: "red", cancelled: "gray", expired: "gray",
  in_stock: "green", low_stock: "amber", out_of_stock: "red", approved: "green", under_review: "blue", suspended: "red",
  active: "green", pending_verification: "amber", deactivated: "gray", assigned: "blue", picked_up: "cyan", in_transit: "cyan",
  delivered: "green", failed: "red", open: "amber", in_progress: "blue", resolved: "green", closed: "gray", accepted: "green", dismissed: "gray",
  trained: "green", insufficient_data: "amber",
};
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "gray"}>{titleCase(status)}</Badge>;
}

export function SampleBadge() {
  return <Badge tone="amber">Sample data</Badge>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton-shimmer rounded-xl", className)} aria-hidden />;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <div role="status" className="flex items-center justify-center gap-2 py-10 text-navy-900/50"><Loader2 className="h-5 w-5 animate-spin" />{label}…</div>;
}

export function EmptyState({ title, body, art = "box", action }: { title: string; body?: string; art?: "box" | "search" | "bell" | "error"; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {(() => { const I = { box: Inbox, search: SearchX, bell: Bell, error: AlertTriangle }[art]; return <span className={cn("mb-4 grid h-14 w-14 place-items-center rounded-2xl", art === "error" ? "bg-red-50 text-danger" : "bg-slate-100 text-slate-500")}><I className="h-6 w-6" /></span>; })()}
      <h3 className="text-base font-semibold">{title}</h3>
      {body && <p className="mt-1 max-w-md text-sm text-navy-900/60">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong";
  return <EmptyState art="error" title="We couldn't load this" body={msg} action={retry && <button onClick={retry} className="text-sm font-semibold text-electric hover:underline">Try again</button>} />;
}
