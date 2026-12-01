import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MediNet — Find Medicines Near You",
    short_name: "MediNet",
    description:
      "Check medicine availability at nearby pharmacies, reserve instantly and get it delivered.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#061A17",
    theme_color: "#061A17",
    categories: ["medical", "health", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Search medicine", short_name: "Search", url: "/search?source=shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "My reservations", short_name: "Reservations", url: "/reservations?source=shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}