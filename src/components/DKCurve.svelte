<script lang="ts">
  import { curveY } from '../lib/engine/verdict';
  import { t } from '../lib/i18n';

  export interface Dot {
    name: string;
    p: number;
    color: number;
    me?: boolean;
  }

  let { dots, ghosts = [] }: { dots: Dot[]; ghosts?: number[] } = $props();

  const W = 340;
  const H = 222;
  const L = 28;
  const R = 10;
  const T = 26;
  const B = 42;
  const x = (p: number) => L + p * (W - L - R);
  const y = (v: number) => T + (1 - v) * (H - T - B);

  const path = $derived(
    Array.from({ length: 101 }, (_, i) => i / 100)
      .map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(curveY(p)).toFixed(1)}`)
      .join(' '),
  );

  const zones = [
    { key: 'stupid', from: 0, to: 0.25 },
    { key: 'despair', from: 0.25, to: 0.45 },
    { key: 'slope', from: 0.45, to: 0.75 },
    { key: 'plateau', from: 0.75, to: 1 },
  ];

  function twoLines(s: string): string[] {
    const w = s.split(' ');
    if (w.length < 2) return [s];
    const half = Math.ceil(w.length / 2);
    return [w.slice(0, half).join(' '), w.slice(half).join(' ')];
  }

  /** Spreads name labels so they don't overlap. */
  const placed = $derived.by(() => {
    const sorted = [...dots].sort((a, b) => a.p - b.p);
    const out: (Dot & { lx: number; ly: number; cy: number })[] = [];
    for (const d of sorted) {
      const cx = x(d.p);
      const cy = y(curveY(d.p));
      let ly = cy - 12;
      for (const o of out) if (Math.abs(o.lx - cx) < 46 && Math.abs(o.ly - ly) < 12) ly = o.ly - 13;
      if (ly < 10) ly = cy + 20;
      out.push({ ...d, lx: cx, ly, cy });
    }
    return out;
  });
  const COLORS = ['#f5c542', '#60a5fa', '#f472b6', '#a3e635', '#fb923c', '#c084fc', '#2dd4bf', '#f87171'];
</script>

<svg viewBox="0 0 {W} {H}" class="curve" role="img" aria-label={dots.map((d) => `${d.name}: ${$t(`zone.${zones.find((z) => d.p < z.to || z.to === 1)!.key}`)}`).join(', ')}>
  {#each zones as z, i (z.key)}
    <rect x={x(z.from)} y={T - 6} width={x(z.to) - x(z.from)} height={H - T - B + 6} fill={i % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.12)'} />
    <text x={(x(z.from) + x(z.to)) / 2} y={H - B + 12} class="zone">
      {#each twoLines($t(`zone.${z.key}`)) as line, j (j)}
        <tspan x={(x(z.from) + x(z.to)) / 2} dy={j ? 10 : 0}>{line}</tspan>
      {/each}
    </text>
  {/each}
  <line x1={L} y1={T - 6} x2={L} y2={H - B} class="axis" />
  <line x1={L} y1={H - B} x2={W - R} y2={H - B} class="axis" />
  <text x={10} y={(T + H - B) / 2} class="axis-label" transform="rotate(-90 10 {(T + H - B) / 2})">{$t('final.confidence')}</text>
  <text x={(L + W - R) / 2} y={H - 3} class="axis-label">{$t('final.competence')}</text>
  <path d={path} class="line" />
  {#each ghosts as g, i (i)}
    <circle cx={x(g)} cy={y(curveY(g))} r="4" class="ghost" />
  {/each}
  {#each placed as d (d.name + d.p)}
    <circle cx={d.lx} cy={d.cy} r={d.me ? 8 : 6.5} fill={COLORS[d.color % 8]} stroke="#fff" stroke-width={d.me ? 3 : 2} />
    <text x={Math.min(W - 30, Math.max(30, d.lx))} y={d.ly} class="name">{d.name}</text>
  {/each}
</svg>

<style>
  .curve {
    width: 100%;
    height: auto;
    display: block;
  }
  .line {
    fill: none;
    stroke: var(--gold);
    stroke-width: 3;
    stroke-linecap: round;
  }
  .axis {
    stroke: rgba(255, 255, 255, 0.5);
    stroke-width: 1.5;
  }
  .axis-label {
    fill: var(--muted);
    font-size: 10px;
    text-anchor: middle;
  }
  .zone {
    fill: var(--muted);
    font-size: 8.5px;
    text-anchor: middle;
  }
  .name {
    fill: #fff;
    font-size: 11px;
    font-weight: 700;
    text-anchor: middle;
    paint-order: stroke;
    stroke: rgba(0, 0, 0, 0.7);
    stroke-width: 3px;
  }
  .ghost {
    fill: none;
    stroke: rgba(255, 255, 255, 0.55);
    stroke-width: 1.5;
    stroke-dasharray: 2 2;
  }
</style>
