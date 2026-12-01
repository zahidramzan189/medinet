"use client";

/**
 * MediNet PWA layer — put <PWAProvider /> once inside <body> in app/layout.tsx.
 *  - Registers the service worker (/sw.js)
 *  - Animated "Install MediNet" bottom sheet (Android: 1-tap install, iPhone: guided steps)
 *  - "New version available" toast after you redeploy on Render
 *  - Offline / back-online pill
 * No extra npm packages needed (React + Tailwind only).
 */

import { useCallback, useEffect, useState } from "react";

type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "medinet-install-dismissed-at";
const SNOOZE_DAYS = 7;
const SHOW_DELAY_MS = 6000; // let the user see the app first

function safeGet(k: string) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k: string, v: string) { try { localStorage.setItem(k, v); } catch {} }

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}
function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function snoozed() {
  const t = Number(safeGet(DISMISS_KEY) || 0);
  return Date.now() - t < SNOOZE_DAYS * 864e5;
}

export default function PWAProvider() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [showSheet, setShowSheet] = useState(false);
  const [closing, setClosing] = useState(false);
  const [ios, setIos] = useState(false);
  const [waitingSW, setWaitingSW] = useState<ServiceWorker | null>(null);
  const [online, setOnline] = useState(true);
  const [flashOnline, setFlashOnline] = useState(false);
  const [installed, setInstalled] = useState(false);

  /* ---------- service worker + update detection ---------- */
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let reloading = false;

    navigator.serviceWorker.register("/sw.js").then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) setWaitingSW(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        sw?.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) setWaitingSW(sw);
        });
      });
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
    }).catch(() => {});

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
  }, []);

  /* ---------- install prompt ---------- */
  useEffect(() => {
    if (isStandalone()) return;
    const iosDevice = isIOS();
    setIos(iosDevice);

    const onBIP = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
      if (!snoozed()) setTimeout(() => setShowSheet(true), SHOW_DELAY_MS);
    };
    const onInstalled = () => { setInstalled(true); setShowSheet(false); setDeferred(null); };

    window.addEventListener("beforeinstallprompt", onBIP);
    window.addEventListener("appinstalled", onInstalled);

    let t: ReturnType<typeof setTimeout> | undefined;
    if (iosDevice && !snoozed()) t = setTimeout(() => setShowSheet(true), SHOW_DELAY_MS);

    const open = () => setShowSheet(true);
    window.addEventListener("medinet:install", open);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBIP);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("medinet:install", open);
      if (t) clearTimeout(t);
    };
  }, []);

  /* ---------- online / offline ---------- */
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => { setOnline(true); setFlashOnline(true); setTimeout(() => setFlashOnline(false), 2500); };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);

  const closeSheet = useCallback((remember = true) => {
    if (remember) safeSet(DISMISS_KEY, String(Date.now()));
    setClosing(true);
    setTimeout(() => { setShowSheet(false); setClosing(false); }, 280);
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    closeSheet(outcome !== "accepted");
  }, [deferred, closeSheet]);

  const applyUpdate = () => waitingSW?.postMessage("SKIP_WAITING");
  const canShowSheet = showSheet && (ios || deferred);

  return (
    <>
      <style>{CSS}</style>

      {/* ---------- Install bottom sheet ---------- */}
      {canShowSheet && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="mn-install-title">
          <div
            className={`absolute inset-0 bg-[#020D0B]/70 backdrop-blur-sm ${closing ? "mn-fade-out" : "mn-fade-in"}`}
            onClick={() => closeSheet()}
          />
          <div
            className={`relative w-full max-w-md overflow-hidden rounded-t-[32px] sm:rounded-[32px] border border-white/10
              bg-[#061A17]/95 text-slate-100 shadow-[0_-20px_80px_-20px_rgba(18,158,108,0.45)]
              pb-[max(1.5rem,env(safe-area-inset-bottom))] ${closing ? "mn-sheet-out" : "mn-sheet-in"}`}
          >
            <div className="mn-blob pointer-events-none absolute -top-24 -left-16 h-56 w-56 rounded-full bg-[#129E6C]/40 blur-3xl" />
            <div className="mn-blob pointer-events-none absolute -bottom-24 -right-16 h-56 w-56 rounded-full bg-[#6BD5CD]/25 blur-3xl [animation-delay:-5s]" />

            <div className="relative px-6 pt-3">
              <div className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-white/20 sm:hidden" />
              <button
                onClick={() => closeSheet()}
                aria-label="Close"
                className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
              </button>

              <div className="flex items-center gap-4">
                <div className="relative shrink-0">
                  <span className="mn-ring absolute -inset-2 rounded-[26px] border-2 border-[#58D09F]/60" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons/icon-192.png" alt="" className="relative h-16 w-16 rounded-[20px] shadow-[0_10px_30px_-6px_rgba(18,158,108,0.8)]" />
                </div>
                <div>
                  <h2 id="mn-install-title" className="text-xl font-bold tracking-tight">
                    Get the <span className="mn-gradient-text">MediNet</span> app
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-400">Free · No Play Store · Under 1 MB</p>
                </div>
              </div>

              <ul className="mt-6 space-y-3">
                {[
                  ["⚡", "Opens instantly", "Full-screen, straight from your home screen"],
                  ["📍", "Pharmacies near you", "Live stock and reservations in one tap"],
                  ["🔄", "Always up to date", "Updates itself automatically, nothing to download"],
                ].map(([icon, title, sub], i) => (
                  <li
                    key={title}
                    className="mn-item flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.04] p-3"
                    style={{ animationDelay: `${120 + i * 80}ms` }}
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#129E6C]/25 to-[#6BD5CD]/15 text-lg">{icon}</span>
                    <div>
                      <p className="text-sm font-semibold">{title}</p>
                      <p className="text-xs text-slate-400">{sub}</p>
                    </div>
                  </li>
                ))}
              </ul>

              {ios ? (
                <div className="mn-item mt-6 rounded-2xl border border-[#58D09F]/20 bg-[#58D09F]/[0.06] p-4" style={{ animationDelay: "400ms" }}>
                  <p className="mb-3 text-sm font-semibold text-[#6BD5CD]">Install on iPhone in 2 steps</p>
                  <ol className="space-y-2.5 text-sm text-slate-300">
                    <li className="flex items-center gap-3">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-xs font-bold">1</span>
                      Tap
                      <span className="inline-grid h-7 w-7 place-items-center rounded-lg bg-white/10">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6BD5CD" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
                      </span>
                      <b className="text-white">Share</b> in Safari
                    </li>
                    <li className="flex items-center gap-3">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-xs font-bold">2</span>
                      Choose <b className="text-white">Add to Home Screen</b>
                    </li>
                  </ol>
                  <button onClick={() => closeSheet()} className="mt-4 w-full rounded-xl bg-white/10 py-3 text-sm font-semibold transition hover:bg-white/15 active:scale-[0.98]">
                    Got it
                  </button>
                </div>
              ) : (
                <div className="mn-item mt-6 space-y-2" style={{ animationDelay: "400ms" }}>
                  <button
                    onClick={install}
                    className="mn-shine relative w-full overflow-hidden rounded-2xl bg-gradient-to-r from-[#0E8A5F] via-[#129E6C] to-[#2BB58A] py-4 text-base font-semibold text-white shadow-[0_12px_40px_-10px_rgba(18,158,108,0.9)] transition active:scale-[0.98]"
                  >
                    Install app
                  </button>
                  <button onClick={() => closeSheet()} className="w-full py-3 text-sm font-medium text-slate-400 transition hover:text-white">
                    Not now
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------- Update toast ---------- */}
      {waitingSW && (
        <div className="mn-toast fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-[110] flex justify-center px-4">
          <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-white/10 bg-[#061A17]/90 p-3 pl-4 text-slate-100 shadow-2xl backdrop-blur-xl">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#58D09F] opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#58D09F]" />
            </span>
            <p className="flex-1 text-sm"><b>New version</b> of MediNet is ready</p>
            <button onClick={applyUpdate} className="rounded-xl bg-gradient-to-r from-[#0E8A5F] to-[#2BB58A] px-4 py-2 text-sm font-semibold text-white active:scale-95">
              Update
            </button>
          </div>
        </div>
      )}

      {/* ---------- Connection pill ---------- */}
      {(!online || flashOnline) && (
        <div className="mn-toast fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[90] flex justify-center px-4 pointer-events-none">
          <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-xl backdrop-blur-xl border
            ${online ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200" : "bg-rose-500/15 border-rose-400/30 text-rose-200"}`}>
            <span className={`h-2 w-2 rounded-full ${online ? "bg-emerald-400" : "bg-rose-400 animate-pulse"}`} />
            {online ? "Back online" : "You're offline — showing last loaded data"}
          </div>
        </div>
      )}

      {installed && <InstalledCelebration />}
    </>
  );
}

function InstalledCelebration() {
  const [show, setShow] = useState(true);
  useEffect(() => { const t = setTimeout(() => setShow(false), 3200); return () => clearTimeout(t); }, []);
  if (!show) return null;
  return (
    <div className="mn-toast fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-[110] flex justify-center px-4 pointer-events-none">
      <div className="flex items-center gap-3 rounded-2xl border border-[#58D09F]/30 bg-[#061A17]/90 px-4 py-3 text-slate-100 shadow-2xl backdrop-blur-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
        <p className="text-sm"><b>MediNet installed!</b> Find it on your home screen 🎉</p>
      </div>
    </div>
  );
}

/** Small "Install app" button for your navbar or landing page. */
export function InstallAppButton({ className = "" }: { className?: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (isStandalone()) return;
    if (isIOS()) { setVisible(true); return; }
    const on = () => setVisible(true);
    const off = () => setVisible(false);
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", off);
    return () => { window.removeEventListener("beforeinstallprompt", on); window.removeEventListener("appinstalled", off); };
  }, []);
  if (!visible) return null;
  return (
    <button
      onClick={() => window.dispatchEvent(new Event("medinet:install"))}
      className={`mn-shine relative inline-flex items-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[#0E8A5F] via-[#129E6C] to-[#2BB58A] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(18,158,108,0.9)] transition hover:brightness-110 active:scale-95 ${className}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
      Install app
    </button>
  );
}

const CSS = `
@keyframes mn-sheet-in{from{transform:translateY(100%);opacity:.4}to{transform:none;opacity:1}}
@keyframes mn-sheet-out{to{transform:translateY(100%);opacity:0}}
@keyframes mn-fade-in{from{opacity:0}}
@keyframes mn-fade-out{to{opacity:0}}
@keyframes mn-item{from{opacity:0;transform:translateY(14px)}}
@keyframes mn-ring{from{transform:scale(.85);opacity:1}to{transform:scale(1.25);opacity:0}}
@keyframes mn-blob{50%{transform:translate(24px,18px) scale(1.12)}}
@keyframes mn-shine{from{transform:translateX(-120%) skewX(-20deg)}to{transform:translateX(320%) skewX(-20deg)}}
@keyframes mn-toast{from{opacity:0;transform:translateY(-12px) scale(.96)}}
@keyframes mn-grad{to{background-position:200% center}}
.mn-sheet-in{animation:mn-sheet-in .5s cubic-bezier(.16,1,.3,1) both}
.mn-sheet-out{animation:mn-sheet-out .28s ease-in both}
.mn-fade-in{animation:mn-fade-in .4s ease both}
.mn-fade-out{animation:mn-fade-out .28s ease both}
.mn-item{animation:mn-item .55s cubic-bezier(.16,1,.3,1) both}
.mn-ring{animation:mn-ring 2.2s ease-out infinite}
.mn-blob{animation:mn-blob 10s ease-in-out infinite}
.mn-toast{animation:mn-toast .45s cubic-bezier(.16,1,.3,1) both}
.mn-shine::after{content:"";position:absolute;top:0;left:0;height:100%;width:35%;
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);animation:mn-shine 2.8s ease-in-out infinite}
.mn-gradient-text{background:linear-gradient(90deg,#58D09F,#6BD5CD,#A7F3D0,#58D09F);background-size:200% auto;
  -webkit-background-clip:text;background-clip:text;color:transparent;animation:mn-grad 4s linear infinite}
@media (prefers-reduced-motion: reduce){
  .mn-sheet-in,.mn-item,.mn-ring,.mn-blob,.mn-toast,.mn-shine::after,.mn-gradient-text{animation:none!important}
}
`;