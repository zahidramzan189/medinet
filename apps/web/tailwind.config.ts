import type { Config } from "tailwindcss";

/**
 * MediNet design tokens — "clinical ink + pharmacy green".
 * Token names are kept from v1 (navy / electric / cyan-glow / ice) so every page re-themes at once:
 *   navy-*     → ink (text, dark surfaces)
 *   electric   → pharmacy green (primary action / brand)
 *   cyan-glow  → mint (accent on dark surfaces)
 *   ice        → cool neutral surfaces
 */
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./features/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#08111E", 900: "#0E1A2B", 800: "#16263C", 700: "#22354F" },
        electric: { DEFAULT: "#0E8A5F", 600: "#0B724E", 400: "#2FA77A", 100: "#DDF1E8" },
        cyan: { glow: "#5BD6A4" },
        ice: { DEFAULT: "#EDF1F5", 50: "#F5F7F9" },
        info: { DEFAULT: "#1F5FD6", 100: "#E3ECFB" },
        success: "#12965E",
        warning: "#C77800",
        danger: "#D63A3A",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(14,138,95,0.15), 0 8px 24px -12px rgba(14,138,95,0.45)",
        card: "0 1px 0 rgba(14,26,43,0.04), 0 1px 3px rgba(14,26,43,0.06)",
        lift: "0 1px 2px rgba(14,26,43,0.06), 0 12px 32px -12px rgba(14,26,43,0.22)",
        inset: "inset 0 1px 0 rgba(255,255,255,0.06)",
      },
      backgroundImage: {
        "hero-navy": "radial-gradient(900px 480px at 82% 18%, rgba(14,138,95,0.22), transparent 62%), linear-gradient(180deg, #0E1A2B 0%, #0A1422 100%)",
        "brand-gradient": "linear-gradient(180deg, #13A06E 0%, #0E8A5F 100%)",
      },
      borderRadius: { xl: "0.625rem", "2xl": "0.875rem", "3xl": "1.25rem" },
      keyframes: {
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
        spin3d: { from: { transform: "rotateX(-14deg) rotateY(0deg)" }, to: { transform: "rotateX(-14deg) rotateY(360deg)" } },
        pulseRing: { "0%": { transform: "scale(.6)", opacity: ".55" }, "100%": { transform: "scale(1.6)", opacity: "0" } },
        rise: { from: { opacity: "0", transform: "translateY(14px)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        float: "float 7s ease-in-out infinite",
        spin3d: "spin3d 18s linear infinite",
        "pulse-ring": "pulseRing 2.4s cubic-bezier(.2,.6,.3,1) infinite",
        rise: "rise .6s cubic-bezier(.2,.7,.2,1) both",
      },
    },
  },
  plugins: [],
} satisfies Config;
