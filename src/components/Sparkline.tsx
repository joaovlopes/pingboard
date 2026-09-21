import type { SeriesPoint } from "@/lib/data";
import { fmtDateTime, fmtMs } from "@/lib/format";

const W = 240;
const H = 48;
const PAD_X = 4;
const PAD_TOP = 6;
const PAD_BOTTOM = 10;
/** Lacunas de até 2,5 blocos ainda ligam os pontos (a cadência real oscila). */
const GAP_BUCKETS = 2.5;

interface Props {
  /** Identificador único (id do alvo): nomeia o clipPath da animação. */
  id: string;
  points: SeriesPoint[];
  nowMs: number;
  hours: number;
  bucketMinutes: number;
  label: string;
}

type Pt = { x: number; y: number };

/**
 * Latência ao longo da janela (eixo X = tempo real, então lacunas de coleta
 * aparecem como lacunas). Coletas com falha viram um tique vermelho na base.
 * O <title> de cada bloco vira tooltip nativo.
 */
export function Sparkline({ id, points, nowMs, hours, bucketMinutes, label }: Props) {
  if (points.length === 0) {
    return <div className="flex h-12 items-center text-xs text-muted">Sem histórico ainda</div>;
  }

  const bucketSec = bucketMinutes * 60;
  const windowSec = hours * 3600;
  const endSec = (Math.floor(nowMs / 1000 / bucketSec) + 1) * bucketSec;
  const startSec = endSec - windowSec;
  const plotW = W - 2 * PAD_X;
  const plotH = H - PAD_TOP - PAD_BOTTOM;
  const baseY = PAD_TOP + plotH;

  const xCenter = (t: number) => PAD_X + ((t + bucketSec / 2 - startSec) / windowSec) * plotW;
  const max = Math.max(50, ...points.map((p) => p.ms ?? 0)) * 1.1;
  const yOf = (ms: number) => PAD_TOP + (1 - ms / max) * plotH;

  const segments: Pt[][] = [];
  let current: Pt[] = [];
  let prevT = 0;
  for (const p of points) {
    if (p.ms === null) {
      if (current.length) segments.push(current);
      current = [];
      continue;
    }
    if (current.length && p.t - prevT > bucketSec * GAP_BUCKETS) {
      segments.push(current);
      current = [];
    }
    current.push({ x: xCenter(p.t), y: yOf(p.ms) });
    prevT = p.t;
  }
  if (current.length) segments.push(current);

  const coords = (pts: Pt[]) => pts.map((pt) => `${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" L");
  const linePath = segments
    .filter((s) => s.length > 1)
    .map((s) => `M${coords(s)}`)
    .join(" ");
  const areaPath = segments
    .filter((s) => s.length > 1)
    .map((s) => `M${coords(s)} L${s[s.length - 1].x.toFixed(1)} ${baseY} L${s[0].x.toFixed(1)} ${baseY} Z`)
    .join(" ");
  const lonePoints = segments.filter((s) => s.length === 1).map((s) => s[0]);

  const endDot = segments.at(-1)?.at(-1);
  const hitW = Math.max((plotW * bucketSec) / windowSec, 2);
  const clipId = `spark-${id}`;
  const windowLabel = hours % 24 === 0 ? `${hours / 24} dias` : `${hours} h`;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={label}>
        <defs>
          <clipPath id={clipId}>
            <rect className="spark-reveal" x="0" y="0" width={W} height={H} />
          </clipPath>
        </defs>
        <line
          x1={PAD_X}
          x2={W - PAD_X}
          y1={baseY}
          y2={baseY}
          stroke="var(--baseline)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        <g clipPath={`url(#${clipId})`}>
          {areaPath && <path d={areaPath} fill="var(--series-1)" fillOpacity="0.1" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--series-1)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {lonePoints.map((pt) => (
            <circle key={pt.x} cx={pt.x} cy={pt.y} r="2" fill="var(--series-1)" />
          ))}
        </g>
        {points
          .filter((p) => p.ok < 1)
          .map((p) => (
            <rect
              key={p.t}
              x={xCenter(p.t) - 1.5}
              y={baseY + 2}
              width="3"
              height="6"
              rx="1.5"
              fill="var(--critical)"
            />
          ))}
        {endDot && (
          <circle
            className="spark-dot"
            cx={endDot.x}
            cy={endDot.y}
            r="4"
            fill="var(--series-1)"
            stroke="var(--surface)"
            strokeWidth="2"
          />
        )}
        {points.map((p) => (
          <rect key={`hit-${p.t}`} x={xCenter(p.t) - hitW / 2} y="0" width={hitW} height={H} fill="transparent">
            <title>
              {`${fmtDateTime(new Date(p.t * 1000).toISOString())} · ${p.ms === null ? "sem resposta" : fmtMs(p.ms)} · ${Math.round(p.ok * 100)}% das coletas OK`}
            </title>
          </rect>
        ))}
      </svg>
      <div className="mt-0.5 flex justify-between text-[10px] text-muted">
        <span>{windowLabel} atrás</span>
        <span>agora</span>
      </div>
    </div>
  );
}
