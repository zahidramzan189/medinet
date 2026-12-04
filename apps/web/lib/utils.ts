import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));
export const pkr = (n: number | null | undefined) => (n == null ? "—" : `Rs ${Number(n).toLocaleString("en-PK", { maximumFractionDigits: 0 })}`);
export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
export const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
export const km = (d: number | null | undefined) => (d == null ? "" : d < 0.05 ? "Under 50 m" : d < 1 ? `${Math.round((d * 1000) / 10) * 10} m` : `${d.toFixed(1)} km`);
export const titleCase = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export function timeAgo(s: string) {
  const sec = (Date.now() - new Date(s).getTime()) / 1000;
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}
export const medicineImage = (form?: string | null) => `/assets/medicines/${form || "other"}.svg`;
/** Opens Google Maps (app on phones) with directions from the current location to this point. */

/** Category icon chosen by keywords in the category's name/slug, so any category name gets a matching picture. */
const CATEGORY_ICONS: [RegExp, string][] = [
  [/allerg/, "allergy"], [/respir|asthma|cough|lung/, "respiratory"], [/antibio|infect/, "antibiotics"],
  [/heart|cardio|blood.?pressure/, "cardio"], [/child|baby|pediatric|paediatric/, "children"], [/skin|derma/, "dermatology"],
  [/diabet|sugar|insulin/, "diabetes"], [/stomach|digest|gastro/, "gastro"], [/pain|fever/, "pain-fever"], [/vitamin|supplement/, "vitamins"],
];
export const categoryIcon = (c: { name: string; slug?: string | null; icon?: string | null }) => {
  const key = `${c.slug || ""} ${c.name}`.toLowerCase();
  const hit = CATEGORY_ICONS.find(([re]) => re.test(key));
  return hit ? `/assets/categories/${hit[1]}.svg` : c.icon || "/assets/categories/antibiotics.svg";
};
export const directionsUrl = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
