"use client";
/**
 * Extruded pharmacy cross built from stacked CSS 3D slices — no WebGL, ~0 KB of JS, GPU-composited.
 * The front face carries an LED-dot texture like a real pharmacy sign. Stops spinning under reduced motion.
 */
export function Cross3D({ size = 220, depth = 36, spinning = true, className = "" }: { size?: number; depth?: number; spinning?: boolean; className?: string }) {
  const layers = 14;
  return (
    <div className={`cross3d-stage relative grid place-items-center ${className}`} style={{ width: size * 1.4, height: size * 1.4 }} aria-hidden>
      <div className={`cross3d ${spinning ? "spinning" : ""}`} style={{ ["--s" as string]: `${size}px` }}>
        <div className="cross3d-glow" />
        {Array.from({ length: layers }).map((_, i) => {
          const z = -depth / 2 + (depth / (layers - 1)) * i;
          const cls = i === layers - 1 ? "slice face" : i === 0 ? "slice back" : "slice";
          const shade = i === 0 || i === layers - 1 ? undefined : { background: `hsl(158 ${70 - i}% ${20 + i * 1.3}%)` };
          return <div key={i} className={cls} style={{ transform: `translateZ(${z}px)`, ...shade }} />;
        })}
        <div className="slice face" style={{ transform: `translateZ(${-depth / 2 - 0.5}px) rotateY(180deg)` }} />
      </div>
      <div className="cross3d-shadow" />
    </div>
  );
}
