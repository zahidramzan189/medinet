"use client";
import { useEffect, useRef } from "react";

/** Pakistani cities on the network (real coordinates). */
const CITIES: { name: string; lat: number; lng: number; major?: boolean }[] = [
  { name: "Karachi", lat: 24.86, lng: 67.0, major: true }, { name: "Lahore", lat: 31.52, lng: 74.36, major: true },
  { name: "Islamabad", lat: 33.68, lng: 73.05, major: true }, { name: "Faisalabad", lat: 31.45, lng: 73.13 },
  { name: "Multan", lat: 30.16, lng: 71.52 }, { name: "Peshawar", lat: 34.01, lng: 71.52, major: true },
  { name: "Quetta", lat: 30.18, lng: 66.97 }, { name: "Hyderabad", lat: 25.4, lng: 68.36 }, { name: "Sialkot", lat: 32.49, lng: 74.52 },
  { name: "Gilgit", lat: 35.92, lng: 74.31 }, { name: "Sukkur", lat: 27.7, lng: 68.86 }, { name: "Gwadar", lat: 25.12, lng: 62.33 },
  { name: "Bahawalpur", lat: 29.4, lng: 71.68 }, { name: "Muzaffarabad", lat: 34.37, lng: 73.47 },
];
/** Label placement (dx, dy, align) so nearby northern cities don't overlap. */
const LABEL: Record<string, [number, number, CanvasTextAlign]> = {
  Karachi: [-12, 16, "right"], Lahore: [12, 14, "left"], Islamabad: [12, -10, "left"], Peshawar: [-12, -8, "right"],
};
const LIFT = 0.3;
const ROUTES: [number, number][] = [[0, 1], [1, 2], [0, 7], [1, 3], [3, 4], [2, 5], [0, 6], [4, 12], [2, 13], [1, 8], [10, 4], [0, 11], [2, 9], [7, 10], [6, 4]];

type V3 = [number, number, number];
const toV = (lat: number, lng: number): V3 => {
  const p = (lat * Math.PI) / 180, l = (lng * Math.PI) / 180;
  return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
};
const slerp = (a: V3, b: V3, t: number): V3 => {
  const d = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(d);
  if (w < 1e-5) return a;
  const s = Math.sin(w), k1 = Math.sin((1 - t) * w) / s, k2 = Math.sin(t * w) / s;
  return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2];
};

/**
 * Canvas 2D "3D" globe: a Fibonacci dot sphere with lat/long rings, glowing city nodes, great-circle arcs
 * lifted off the surface and data pulses travelling along them. Drag to rotate. Pauses off-screen and
 * draws a single still frame for prefers-reduced-motion. No WebGL or external libraries.
 */
export function NetworkGlobe({ className = "", dots = 1400, zoom = 1 }: { className?: string; dots?: number; zoom?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pts: V3[] = [];
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < dots; i++) {
      const y = 1 - (i / (dots - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
      pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
    }
    const cities = CITIES.map((c) => ({ ...c, v: toV(c.lat, c.lng), phase: Math.random() * Math.PI * 2 }));
    const arcs = ROUTES.map(([a, b], i) => ({ a: cities[a].v, b: cities[b].v, speed: 0.12 + (i % 5) * 0.035, offset: Math.random() }));

    let w = 0, h = 0, dpr = 1, raf = 0, visible = true, t0 = performance.now();
    let dragYaw = 0, dragPitch = 0, dragging = false, lx = 0, ly = 0, velo = 0;

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const r = canvas.getBoundingClientRect(); w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduce) loop(); }, { threshold: 0 });
    io.observe(canvas);

    const down = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      dragYaw += dx * 0.006; velo = dx * 0.006; dragPitch = Math.max(-0.6, Math.min(0.6, dragPitch + dy * 0.004));
      if (reduce) draw(performance.now());
    };
    const up = () => { dragging = false; };
    canvas.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);

    function draw(now: number) {
      // A hidden (display:none) or not-yet-laid-out canvas has no size: nothing to draw, and radii would go negative.
      if (w < 24 || h < 24) return;
      const t = Math.max(0, (now - t0) / 1000);
      if (!dragging) { dragYaw += velo; velo *= 0.94; }
      // Face Pakistan (≈70°E, 30°N) and sway gently around it so the network stays in view.
      const yaw = -(70 * Math.PI) / 180 + Math.sin(t * 0.16) * (0.35 / zoom) + dragYaw;
      // Tilt so Pakistan sits at the visual centre even when the sphere's centre is pushed down by zoom.
      const pitch = (30 * Math.PI) / 180 - Math.asin(Math.min(0.9, (0.36 * (zoom - 1) + 0.2) / zoom)) + dragPitch;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      // zoom > 1 brings Pakistan closer: a larger sphere whose centre sits lower, like a view from orbit.
      const R = Math.min(w, h) * 0.44 * zoom, ox = w / 2, oy = h / 2 + (zoom - 1) * R * 0.36;
      const proj = (v: V3, lift = 1): [number, number, number] => {
        const x = v[0] * cy + v[2] * sy, z0 = -v[0] * sy + v[2] * cy;
        const y = v[1] * cp - z0 * sp, z = v[1] * sp + z0 * cp;
        const persp = 1 / (1 - z * 0.18);
        return [ox + x * R * lift * persp, oy - y * R * lift * persp, z];
      };

      ctx.clearRect(0, 0, w, h);
      // atmosphere
      if (!(R > 0)) return;
      const AR = Math.max(R, Math.min(R * 1.35, Math.min(w, h) / 2 - 2));
      const g = ctx.createRadialGradient(ox, oy, R * 0.75, ox, oy, AR);
      g.addColorStop(0, "rgba(19,160,110,0.28)"); g.addColorStop(0.45, "rgba(19,160,110,0.08)"); g.addColorStop(1, "rgba(19,160,110,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ox, oy, AR, 0, Math.PI * 2); ctx.fill();
      // body
      const body = ctx.createRadialGradient(ox - R * 0.35, oy - R * 0.4, R * 0.1, ox, oy, R);
      body.addColorStop(0, "rgba(34,90,78,0.6)"); body.addColorStop(1, "rgba(5,12,22,0.85)");
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(ox, oy, R, 0, Math.PI * 2); ctx.fill();
      // rim light
      ctx.strokeStyle = "rgba(91,214,164,0.55)"; ctx.lineWidth = 1.6; ctx.shadowColor = "rgba(91,214,164,0.9)"; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(ox, oy, R, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;

      // latitude / longitude rings (front only)
      ctx.lineWidth = 0.6;
      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath(); let started = false;
        for (let lng = 0; lng <= 360; lng += 4) {
          const [x, y, z] = proj(toV(lat, lng));
          if (z > 0) { if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); } else started = false;
        }
        ctx.strokeStyle = "rgba(148,233,200,0.07)"; ctx.stroke();
      }
      for (let lng = 0; lng < 360; lng += 30) {
        ctx.beginPath(); let started = false;
        for (let lat = -90; lat <= 90; lat += 4) {
          const [x, y, z] = proj(toV(lat, lng));
          if (z > 0) { if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y); } else started = false;
        }
        ctx.strokeStyle = "rgba(148,233,200,0.06)"; ctx.stroke();
      }

      // dot sphere
      for (const p of pts) {
        const [x, y, z] = proj(p);
        if (z < -0.15) continue;
        const a = Math.max(0, z) * 0.55 + 0.06;
        ctx.fillStyle = `rgba(160,240,210,${a.toFixed(3)})`;
        const s = 0.6 + Math.max(0, z) * 0.9;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }

      // arcs + pulses
      for (const arc of arcs) {
        const N = 40; let prev: [number, number, number] | null = null;
        ctx.lineWidth = 1.2;
        for (let i = 0; i <= N; i++) {
          const k = i / N, v = slerp(arc.a, arc.b, k), lift = 1 + Math.sin(Math.PI * k) * LIFT;
          const p = proj(v, lift);
          if (prev && p[2] > -0.05 && prev[2] > -0.05) {
            ctx.strokeStyle = `rgba(91,214,164,${(0.18 + Math.max(0, p[2]) * 0.35).toFixed(3)})`;
            ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
          }
          prev = p;
        }
        const k = (t * arc.speed + arc.offset) % 1;
        const p = proj(slerp(arc.a, arc.b, k), 1 + Math.sin(Math.PI * k) * LIFT);
        if (p[2] > 0) {
          const pg = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 9 * Math.sqrt(zoom));
          pg.addColorStop(0, "rgba(220,255,240,0.95)"); pg.addColorStop(0.3, "rgba(91,214,164,0.6)"); pg.addColorStop(1, "rgba(91,214,164,0)");
          ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(p[0], p[1], 9 * Math.sqrt(zoom), 0, Math.PI * 2); ctx.fill();
        }
      }

      // cities
      ctx.font = "600 11px Inter, 'Segoe UI', system-ui, sans-serif";
      for (const c of cities) {
        const [x, y, z] = proj(c.v);
        if (z < 0) continue;
        const pulse = Math.max(0, (t * 0.6 + c.phase) % 1);
        ctx.strokeStyle = `rgba(91,214,164,${(0.6 * (1 - pulse) * z).toFixed(3)})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, 3 + pulse * (c.major ? 18 : 11) * Math.sqrt(Math.max(0.1, zoom))), 0, Math.PI * 2); ctx.stroke();
        const cg = ctx.createRadialGradient(x, y, 0, x, y, c.major ? 10 : 7);
        cg.addColorStop(0, "rgba(255,255,255,1)"); cg.addColorStop(0.35, "rgba(91,214,164,0.9)"); cg.addColorStop(1, "rgba(91,214,164,0)");
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(x, y, c.major ? 10 : 7, 0, Math.PI * 2); ctx.fill();
        const lab = LABEL[c.name];
        if (lab && z > 0.25) {
          ctx.textAlign = lab[2];
          ctx.fillStyle = "rgba(5,11,20,0.75)";
          const tw = ctx.measureText(c.name).width, lx = lab[2] === "right" ? x + lab[0] - tw - 6 : x + lab[0] - 6;
          ctx.beginPath(); ctx.roundRect(lx, y + lab[1] - 12, tw + 12, 18, 6); ctx.fill();
          ctx.fillStyle = `rgba(230,255,245,${Math.min(1, z * 1.4).toFixed(3)})`;
          ctx.fillText(c.name, x + lab[0], y + lab[1]);
          ctx.textAlign = "left";
        }
      }
    }

    function loop() {
      cancelAnimationFrame(raf);
      const step = (now: number) => { draw(now); if (visible) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    }
    if (reduce) draw(performance.now()); else loop();

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      canvas.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
    };
  }, [dots, zoom]);

  return <canvas ref={ref} style={zoom >= 1.5 ? { maskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 72%, transparent 100%)", WebkitMaskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 72%, transparent 100%)" } : undefined} className={`h-full w-full cursor-grab touch-pan-y active:cursor-grabbing ${className}`} role="img" aria-label="Animated globe showing MediNet's pharmacy network across Pakistani cities" />;
}
