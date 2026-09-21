"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtMs } from "@/lib/format";

export interface NetMapNode {
  id: string;
  label: string;
  host: string;
  group: string;
  kind: "http" | "dns";
  /** null = ainda sem dados */
  ok: boolean | null;
  total: number | null;
  dns: number | null;
  tcp: number | null;
  tls: number | null;
  ttfb: number | null;
}

// Replay em câmera lenta: 1 ms medido vira SLOW ms na tela.
const SLOW = 12;
const CYCLE_MS = 14_000;
const MAX_OFFSET_MS = 3_500;
const MIN_TRIP_MS = 700;
const MAX_TRIP_MS = 8_000;
const FAIL_TRIP_MS = 2_400;
const FLASH_MS = 700;
const TRAIL = 7;
const HIT_RADIUS = 22;

interface Colors {
  surface: string;
  ink: string;
  ink2: string;
  muted: string;
  grid: string;
  s1: string;
  s2: string;
  s3: string;
  s4: string;
  good: string;
  critical: string;
  font: string;
}

interface Geometry {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  narrow: boolean;
  pts: { x: number; y: number; ux: number; uy: number }[];
}

interface Tip {
  i: number;
  x: number;
  y: number;
  below: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function readColors(): Colors {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    surface: v("--surface"),
    ink: v("--ink"),
    ink2: v("--ink-2"),
    muted: v("--muted"),
    grid: v("--grid"),
    s1: v("--series-1"),
    s2: v("--series-2"),
    s3: v("--series-3"),
    s4: v("--series-4"),
    good: v("--good"),
    critical: v("--critical"),
    font: v("--font-geist-mono") || "ui-monospace, monospace",
  };
}

/** Alvos em círculo (elipse), com um respiro entre grupos. */
function computeGeometry(nodes: NetMapNode[], w: number, h: number): Geometry {
  const narrow = w < 640;
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(60, w / 2 - (narrow ? 28 : 130));
  const ry = Math.max(60, h / 2 - (narrow ? 28 : 44));
  const GAP = 1.6;
  const slots: number[] = [];
  let slot = GAP / 2;
  nodes.forEach((n, i) => {
    if (i > 0 && n.group !== nodes[i - 1].group) slot += GAP;
    slots.push(slot);
    slot += 1;
  });
  const total = slot + GAP / 2;
  const pts = slots.map((s) => {
    const a = -Math.PI / 2 + (s / total) * Math.PI * 2;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    return { x: cx + rx * ux, y: cy + ry * uy, ux, uy };
  });
  return { cx, cy, rx, ry, narrow, pts };
}

/** Cor da fase da conexão em que o pulso está (f = fração do tempo total, 0 a 1). */
function phaseColor(node: NetMapNode, f: number, c: Colors): string {
  const parts = [node.dns, node.tcp, node.tls, node.ttfb].map((v) => v ?? 0);
  const sum = parts.reduce((a, b) => a + b, 0);
  const colors = [c.s1, c.s2, c.s3, c.s4];
  if (sum <= 0) return c.s1;
  let acc = 0;
  for (let i = 0; i < parts.length; i++) {
    acc += parts[i] / sum;
    if (f <= acc) return colors[i];
  }
  return colors[3];
}

export function NetMap({ nodes: input }: { nodes: NetMapNode[] }) {
  // Chave estável: um refresh com os mesmos dados não reinicia a animação.
  const dataKey = JSON.stringify(input);
  const nodes = useMemo(() => JSON.parse(dataKey) as NetMapNode[], [dataKey]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef(-1);
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const scheme = matchMedia("(prefers-color-scheme: light)");
    let colors = readColors();
    let geo = computeGeometry(nodes, 1, 1);
    let w = 0;
    let h = 0;
    let raf = 0;
    let onScreen = true;
    let cycleIdx = -1;
    let offsets: number[] = nodes.map(() => 0);
    const t0 = performance.now();

    const draw = (elapsed: number) => {
      const { cx, cy, rx, ry, pts, narrow } = geo;
      const c = colors;
      const animated = !reduced.matches;
      const hover = hoverRef.current;

      const idx = Math.floor(elapsed / CYCLE_MS);
      if (idx !== cycleIdx) {
        cycleIdx = idx;
        offsets = nodes.map(() => Math.random() * MAX_OFFSET_MS);
      }
      const cyc = elapsed % CYCLE_MS;

      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";

      // Radar do coletor: dois anéis que se expandem continuamente.
      if (animated) {
        for (let k = 0; k < 2; k++) {
          const ph = (elapsed / 5000 + k * 0.5) % 1;
          ctx.globalAlpha = (1 - ph) * 0.16;
          ctx.strokeStyle = c.s1;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx * ph * 1.02, ry * ph * 1.02, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // Enlaces
      pts.forEach((p, i) => {
        ctx.strokeStyle = i === hover ? c.ink2 : c.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      });

      // Pulsos: replay da última rodada, um por alvo.
      if (animated) {
        nodes.forEach((node, i) => {
          if (node.ok === null) return;
          const p = pts[i];
          const at = (f: number) => ({ x: cx + (p.x - cx) * f, y: cy + (p.y - cy) * f });
          const trip = node.ok
            ? clamp((node.total ?? 100) * SLOW, MIN_TRIP_MS, MAX_TRIP_MS)
            : FAIL_TRIP_MS;
          const el = cyc - offsets[i];
          if (el < 0) return;

          if (el <= trip) {
            const prog = el / trip;
            if (node.ok) {
              for (let k = 0; k < TRAIL; k++) {
                const pk = prog - k * 0.015;
                if (pk < 0) break;
                const q = at(pk < 0.5 ? pk * 2 : 2 - pk * 2);
                ctx.globalAlpha = (1 - k / TRAIL) * 0.85;
                ctx.fillStyle = phaseColor(node, pk, c);
                ctx.beginPath();
                ctx.arc(q.x, q.y, 3.4 - k * 0.25, 0, Math.PI * 2);
                ctx.fill();
              }
            } else {
              // A requisição que falhou avança e se dissolve no caminho.
              const q = at(prog * 0.6);
              ctx.globalAlpha = prog > 0.75 ? (1 - prog) / 0.25 : 1;
              ctx.fillStyle = c.critical;
              ctx.beginPath();
              ctx.arc(q.x, q.y, 3.4, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }

          // Chegada ao alvo (ok) ou marca de falha.
          const arrive = node.ok ? trip / 2 : trip;
          const since = el - arrive;
          if (since >= 0 && since < FLASH_MS) {
            const u = since / FLASH_MS;
            ctx.globalAlpha = (1 - u) * 0.7;
            ctx.lineWidth = 2;
            if (node.ok) {
              ctx.strokeStyle = c.good;
              ctx.beginPath();
              ctx.arc(p.x, p.y, 6 + u * 12, 0, Math.PI * 2);
              ctx.stroke();
            } else {
              const q = at(0.6);
              ctx.strokeStyle = c.critical;
              ctx.beginPath();
              ctx.moveTo(q.x - 5, q.y - 5);
              ctx.lineTo(q.x + 5, q.y + 5);
              ctx.moveTo(q.x + 5, q.y - 5);
              ctx.lineTo(q.x - 5, q.y + 5);
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }
        });
      }

      // Nós, com anel da cor da superfície (separa do que passa por baixo).
      nodes.forEach((node, i) => {
        const p = pts[i];
        const color = node.ok === null ? c.muted : node.ok ? c.good : c.critical;
        const r = i === hover ? 7 : 5;
        if (animated && node.ok) {
          ctx.globalAlpha = 0.22 * (0.5 + 0.5 * Math.sin(elapsed / 1000 + i * 0.9));
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = c.surface;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Coletor no centro
      ctx.fillStyle = c.surface;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c.s1;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `11px ${c.font}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      const caption = "coletor · GitHub Actions";
      const cw = ctx.measureText(caption).width + 14;
      ctx.fillStyle = c.surface;
      ctx.fillRect(cx - cw / 2, cy + 18, cw, 18);
      ctx.fillStyle = c.ink2;
      ctx.fillText(caption, cx, cy + 27);

      // Rótulos (no celular ficam só o nó e o tooltip)
      if (!narrow) {
        nodes.forEach((node, i) => {
          const p = pts[i];
          const lx = p.x + p.ux * 14;
          const ly = p.y + p.uy * 14;
          ctx.textAlign = p.ux > 0.25 ? "left" : p.ux < -0.25 ? "right" : "center";
          const off = p.uy < -0.6 ? -13 : p.uy > 0.6 ? 13 : 0;
          ctx.font = `11px ${c.font}`;
          ctx.fillStyle = i === hover ? c.ink : c.ink2;
          ctx.fillText(node.label, lx, ly + off - 6.5);
          ctx.font = `10px ${c.font}`;
          ctx.fillStyle = c.muted;
          ctx.fillText(node.ok === null ? "sem dados" : node.ok ? fmtMs(node.total) : "falhou", lx, ly + off + 6.5);
        });
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!onScreen || document.visibilityState !== "visible" || reduced.matches) return;
      // O timestamp do rAF pode ser alguns ms anterior ao t0: nunca deixa o tempo ficar negativo.
      draw(Math.max(0, now - t0));
    };

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      geo = computeGeometry(nodes, w, h);
      draw(performance.now() - t0);
    };

    const pick = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let best = -1;
      let bestD = HIT_RADIUS * HIT_RADIUS;
      geo.pts.forEach((p, i) => {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best === hoverRef.current) return;
      hoverRef.current = best;
      canvas.style.cursor = best >= 0 ? "pointer" : "default";
      setTip(
        best < 0
          ? null
          : {
              i: best,
              x: clamp(geo.pts[best].x, 100, Math.max(100, w - 100)),
              y: geo.pts[best].y,
              below: geo.pts[best].y < 110,
            },
      );
      if (reduced.matches) draw(0);
    };

    const leave = () => {
      hoverRef.current = -1;
      canvas.style.cursor = "default";
      setTip(null);
      if (reduced.matches) draw(0);
    };

    const recolor = () => {
      colors = readColors();
      draw(performance.now() - t0);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
    });
    visibility.observe(wrap);
    canvas.addEventListener("pointermove", pick);
    canvas.addEventListener("pointerdown", pick);
    canvas.addEventListener("pointerleave", leave);
    scheme.addEventListener("change", recolor);
    reduced.addEventListener("change", recolor);
    resize();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      visibility.disconnect();
      canvas.removeEventListener("pointermove", pick);
      canvas.removeEventListener("pointerdown", pick);
      canvas.removeEventListener("pointerleave", leave);
      scheme.removeEventListener("change", recolor);
      reduced.removeEventListener("change", recolor);
    };
  }, [nodes]);

  const up = nodes.filter((n) => n.ok).length;
  const tipNode = tip ? nodes[tip.i] : null;

  return (
    <div className="overflow-hidden rounded-xl bg-surface ring-1 ring-hairline">
      <div ref={wrapRef} className="relative h-[400px] w-full sm:h-[460px]">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`Mapa de rede da última rodada de coletas: ${up} de ${nodes.length} alvos online. Os mesmos dados estão nos cartões e na tabela abaixo.`}
          className="absolute inset-0 h-full w-full touch-pan-y"
        />
        {tip && tipNode && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 w-max max-w-[230px] rounded-lg bg-page px-3 py-2 text-xs shadow-lg ring-1 ring-hairline"
            style={{
              left: tip.x,
              top: tip.y,
              transform: tip.below ? "translate(-50%, 14px)" : "translate(-50%, calc(-100% - 14px))",
            }}
          >
            <p className="font-semibold text-ink">{tipNode.label}</p>
            <p className="font-mono text-muted">{tipNode.host}</p>
            <p className="mt-1 text-ink-2">
              {tipNode.ok === null
                ? "Sem dados ainda"
                : tipNode.ok
                  ? `Online · ${fmtMs(tipNode.total)}`
                  : "Fora do ar na última coleta"}
            </p>
            {tipNode.ok && tipNode.kind === "http" && (
              <p className="mt-0.5 font-mono text-ink-2">
                DNS {fmtMs(tipNode.dns)} · TCP {fmtMs(tipNode.tcp)} · TLS {fmtMs(tipNode.tls)} · TTFB{" "}
                {fmtMs(tipNode.ttfb)}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-hairline px-4 py-3 text-xs text-ink-2">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {[
            ["DNS", "var(--series-1)"],
            ["TCP", "var(--series-2)"],
            ["TLS", "var(--series-3)"],
            ["TTFB", "var(--series-4)"],
          ].map(([name, color]) => (
            <li key={name} className="flex items-center gap-1.5">
              <span className="size-2 rounded-[2px]" style={{ background: color }} aria-hidden="true" />
              {name}
            </li>
          ))}
        </ul>
        <p>
          Replay da última rodada em câmera lenta ({SLOW}×): cada pulso reproduz uma requisição medida.{" "}
          <span className="sm:hidden">Toque em um alvo para ver as fases.</span>
          <span className="hidden sm:inline">Passe o mouse em um alvo para ver as fases.</span>
        </p>
      </div>
    </div>
  );
}
