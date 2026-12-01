import type { Metadata, Viewport } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import { Providers } from "./providers";
import { ChatWidget } from "@/features/chat/ChatWidget";
import PWAProvider from "@/components/pwa/PWAProvider";

export const metadata: Metadata = {
  title: { default: "MediNet — Medicine Availability Network", template: "%s · MediNet" },
  description: "Find medicines in stock at verified pharmacies near you, compare prices and reserve for pickup.",
  applicationName: "MediNet",
  appleWebApp: {
    capable: true,
    title: "MediNet",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/assets/brand/logo-mark.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#061A17",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" style={{ ["--font-sans" as string]: "Inter, 'Segoe UI', Roboto, sans-serif", ["--font-display" as string]: "'Plus Jakarta Sans', Inter, 'Segoe UI', sans-serif" }}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
        <Providers>
          {children}
          <ChatWidget />
        </Providers>
        <PWAProvider />
      </body>
    </html>
  );
}