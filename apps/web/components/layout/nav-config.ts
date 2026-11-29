import {
  Activity, AlertTriangle, BarChart3, Bell, Boxes, Building2, CalendarClock, ClipboardCheck, ClipboardList, FileBarChart, FileSearch,
  FolderTree, Heart, History, LayoutDashboard, LifeBuoy, LineChart, Map, MapPin, MessageSquareWarning, Package, Pill, Radar, Scale, Search,
  Settings, ShieldCheck, Store, Truck, User, Users, Brain, Megaphone, ScrollText,
} from "lucide-react";
import type { Role } from "@/types/api";

export type NavItem = { href: string; label: string; icon: React.ElementType };
export type NavGroup = { title?: string; items: NavItem[] };

export const NAV: Record<Role, NavGroup[]> = {
  customer: [
    { items: [{ href: "/customer", label: "Dashboard", icon: LayoutDashboard }, { href: "/customer/search", label: "Search medicines", icon: Search },
      { href: "/customer/pharmacies", label: "Nearby pharmacies", icon: MapPin }, { href: "/customer/compare", label: "Price comparison", icon: Scale }] },
    { title: "My activity", items: [{ href: "/customer/reservations", label: "My reservations", icon: ClipboardList },
      { href: "/customer/favorites/medicines", label: "Favorite medicines", icon: Heart }, { href: "/customer/favorites/pharmacies", label: "Favorite pharmacies", icon: Store },
      { href: "/customer/history", label: "Search history", icon: History }, { href: "/customer/notifications", label: "Notifications", icon: Bell }] },
    { title: "Account", items: [{ href: "/customer/profile", label: "Profile", icon: User }, { href: "/customer/settings", label: "Settings", icon: Settings },
      { href: "/customer/support", label: "Help & support", icon: LifeBuoy }, { href: "/customer/feedback", label: "Feedback", icon: MessageSquareWarning }] },
  ],
  pharmacist: [
    { items: [{ href: "/pharmacy", label: "Dashboard", icon: LayoutDashboard }, { href: "/pharmacy/reservations", label: "Reservation requests", icon: ClipboardList }] },
    { title: "Inventory", items: [{ href: "/pharmacy/inventory", label: "Inventory", icon: Boxes }, { href: "/pharmacy/inventory/new", label: "Add medicine", icon: Pill },
      { href: "/pharmacy/inventory/stock", label: "Stock management", icon: Package }, { href: "/pharmacy/inventory/batches", label: "Batches", icon: FolderTree },
      { href: "/pharmacy/inventory/expiry", label: "Expiry management", icon: CalendarClock }, { href: "/pharmacy/inventory/low-stock", label: "Low stock alerts", icon: AlertTriangle },
      { href: "/pharmacy/transactions", label: "Stock history", icon: History }] },
    { title: "Insights", items: [{ href: "/pharmacy/analytics", label: "Analytics", icon: BarChart3 }, { href: "/pharmacy/reports", label: "Reports", icon: FileBarChart }] },
    { title: "Pharmacy", items: [{ href: "/pharmacy/profile", label: "Pharmacy profile", icon: Store }, { href: "/pharmacy/registration-status", label: "Registration status", icon: ClipboardCheck },
      { href: "/pharmacy/verification", label: "Verification documents", icon: ShieldCheck }, { href: "/pharmacy/staff", label: "Staff", icon: Users },
      { href: "/pharmacy/notifications", label: "Notifications", icon: Bell }, { href: "/pharmacy/settings", label: "Settings", icon: Settings }] },
  ],
  admin: [
    { items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }, { href: "/admin/users", label: "Users", icon: Users }] },
    { title: "Network", items: [{ href: "/admin/pharmacies", label: "Pharmacies", icon: Building2 }, { href: "/admin/pharmacies/approvals", label: "Approvals", icon: ClipboardCheck },
      { href: "/admin/medicines", label: "Medicine catalog", icon: Pill }, { href: "/admin/categories", label: "Categories", icon: FolderTree },
      { href: "/admin/inventory", label: "Inventory monitor", icon: Boxes }, { href: "/admin/reservations", label: "Reservations", icon: ClipboardList }] },
    { title: "Intelligence", items: [{ href: "/admin/analytics", label: "Network analytics", icon: Activity }, { href: "/admin/demand", label: "Demand analytics", icon: LineChart },
      { href: "/admin/shortages", label: "Shortage monitor", icon: Radar }, { href: "/admin/anomalies", label: "Anomaly detection", icon: Brain }, { href: "/admin/reports", label: "Reports", icon: FileBarChart }] },
    { title: "Operations", items: [{ href: "/admin/complaints", label: "Complaints", icon: MessageSquareWarning }, { href: "/admin/notifications", label: "Notifications", icon: Megaphone },
      { href: "/admin/audit-logs", label: "Audit logs", icon: ScrollText }, { href: "/admin/settings", label: "System settings", icon: Settings }, { href: "/admin/profile", label: "Profile", icon: User }] },
  ],
  delivery: [
    { items: [{ href: "/delivery", label: "Dashboard", icon: LayoutDashboard }, { href: "/delivery/deliveries", label: "Assigned deliveries", icon: Truck },
      { href: "/delivery/history", label: "Delivery history", icon: History }, { href: "/delivery/profile", label: "Profile", icon: User }] },
  ],
  analyst: [
    { items: [{ href: "/analyst", label: "Dashboard", icon: LayoutDashboard }, { href: "/analyst/demand", label: "Demand reports", icon: LineChart },
      { href: "/analyst/regional", label: "Regional availability", icon: Map }, { href: "/analyst/shortages", label: "Shortage trends", icon: FileSearch },
      { href: "/analyst/predictions", label: "AI predictions", icon: Brain }] },
  ],
};
