<script lang="ts">
  import { withinWidth } from '../lib/engine/rules';
  import type { Question } from '../lib/engine/types';
  import {
    displayLimit,
    formatNumber,
    formatRange,
    formatValue,
    parseNumber,
    roundNice,
    toPos,
    toValue,
  } from '../lib/format';
  import { lang, t } from '../lib/i18n';

  let {
    q,
    solo = false,
    disabled = false,
    onchange,
  }: {
    q: Question;
    /** Solo play keeps the width limit; in group games any width is allowed and the narrowest wins. */
    solo?: boolean;
    disabled?: boolean;
    onchange: (range: [number, number] | null) => void;
  } = $props();

  const limit = $derived(displayLimit(q));

  // Start in the middle of the slider with half the allowed width.
  function initial(): [number, number] {
    const mid = toValue(q, 0.5);
    if (q.scale === 'log') {
      const r = Math.sqrt(limit);
      return [roundNice(q, mid / Math.sqrt(r)), roundNice(q, mid * Math.sqrt(r))];
    }
    return [roundNice(q, mid - limit / 4), roundNice(q, mid + limit / 4)];
  }

  // The parent re-creates this component for every question, so it initialises once.
  const start = initial();
  let lo = $state(start[0]);
  let hi = $state(start[1]);
  let mode = $state<'slider' | 'type'>('slider');
  let loText = $state('');
  let hiText = $state('');
  let track = $state<HTMLDivElement>();
  let dragging: 'lo' | 'hi' | 'both' | null = null;
  /** For dragging the whole range: where the drag started, and the range then. */
  let grab = { p: 0, lo: 0, hi: 0, off: 0 };

  const valid = $derived(Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi && (q.scale !== 'log' || lo > 0));
  const tooWide = $derived(solo && valid && !withinWidth(q, lo, hi));

  $effect(() => {
    onchange(valid ? [lo, hi] : null);
  });

  function setLo(v: number) {
    v = Math.max(q.min!, Math.min(q.max!, roundNice(q, v)));
    lo = v;
    if (hi < lo) hi = lo;
  }

  function setHi(v: number) {
    v = Math.max(q.min!, Math.min(q.max!, roundNice(q, v)));
    hi = v;
    if (lo > hi) lo = hi;
  }

  /** Pointer position along the track, 0–1, not clamped: handles stick out past the ends. */
  function posFromEvent(e: PointerEvent): number {
    const r = track!.getBoundingClientRect();
    return (e.clientX - r.left) / r.width;
  }

  function down(e: PointerEvent) {
    if (disabled) return;
    // Stop the browser from starting a text selection, which it would then treat as a
    // native drag-and-drop (the semi-transparent "ghost" copy of the element).
    e.preventDefault();
    (e.target as HTMLElement).focus?.();
    const p = posFromEvent(e);
    const pLo = toPos(q, lo);
    const pHi = toPos(q, hi);
    // Handles sit outside the range: left of it moves the bottom, right of it the top,
    // and the band between them moves the whole range.
    const onHandle = (e.target as HTMLElement).classList.contains('handle');
    dragging = p < pLo ? 'lo' : p > pHi ? 'hi' : 'both';
    if (onHandle) dragging = (e.target as HTMLElement).classList.contains('lo') ? 'lo' : 'hi';
    // Grabbing a handle keeps its offset, so the value doesn't jump to the finger.
    const off = onHandle ? (dragging === 'lo' ? pLo : pHi) - p : 0;
    grab = { p, lo: pLo, hi: pHi, off };
    track!.setPointerCapture(e.pointerId);
    if (dragging !== 'both') move(e);
  }

  function move(e: PointerEvent) {
    if (!dragging) return;
    const p = posFromEvent(e);
    const at = Math.max(0, Math.min(1, p + grab.off));
    if (dragging === 'lo') setLo(toValue(q, at));
    else if (dragging === 'hi') setHi(toValue(q, at));
    else {
      const d = Math.max(-grab.lo, Math.min(1 - grab.hi, p - grab.p));
      const nLo = toValue(q, grab.lo + d);
      lo = Math.max(q.min!, nLo);
      hi = Math.max(lo, Math.min(q.max!, toValue(q, grab.hi + d)));
    }
  }

  function up() {
    dragging = null;
  }

  function key(which: 'lo' | 'hi', e: KeyboardEvent) {
    if (disabled) return;
    const step = e.shiftKey ? 0.05 : 0.01;
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0;
    if (!d) return;
    e.preventDefault();
    if (which === 'lo') setLo(toValue(q, toPos(q, lo) + d));
    else setHi(toValue(q, toPos(q, hi) + d));
  }

  function toTyping() {
    loText = formatNumber(lo, $lang, q.unit);
    hiText = formatNumber(hi, $lang, q.unit);
    mode = 'type';
  }

  function typed() {
    const a = parseNumber(loText, $lang);
    const b = parseNumber(hiText, $lang);
    lo = a;
    hi = b;
  }

  function toSlider() {
    if (valid) {
      setLo(lo);
      setHi(hi);
    } else {
      [lo, hi] = initial();
    }
    mode = 'slider';
  }

  const limitText = $derived(
    !solo
      ? $t('q.narrowestWins')
      : q.scale === 'log'
      ? $t('q.maxRatio', { ratio: formatNumber(limit, $lang) })
      : $t('q.maxWidth', {
          limit: formatValue(
            ['year', 'years', 'count', 'people', 'days'].includes(q.unit ?? '') ? Math.floor(limit) : limit,
            q.unit === 'year' ? 'years' : q.unit,
            $lang,
          ),
        }),
  );
</script>

<div class="ballpark" class:disabled>
  <div class="readout" aria-live="polite">
    {#if valid}{formatRange(lo, hi, q.unit, $lang)}{:else}–{/if}
  </div>

  {#if mode === 'slider'}
    <div
      class="track"
      bind:this={track}
      onpointerdown={down}
      ondragstart={(e) => e.preventDefault()}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      role="presentation"
    >
      <div class="rail"></div>
      <div class="fill" style="left:{toPos(q, lo) * 100}%; width:{(toPos(q, hi) - toPos(q, lo)) * 100}%"></div>
      <div
        class="handle lo"
        style="left:{toPos(q, lo) * 100}%"
        role="slider"
        tabindex={disabled ? -1 : 0}
        aria-label={$t('q.lowHandle')}
        aria-valuemin={q.min}
        aria-valuemax={q.max}
        aria-valuenow={lo}
        aria-valuetext={formatValue(lo, q.unit, $lang)}
        aria-disabled={disabled}
        onkeydown={(e) => key('lo', e)}
      ></div>
      <div
        class="handle hi"
        style="left:{toPos(q, hi) * 100}%"
        role="slider"
        tabindex={disabled ? -1 : 0}
        aria-label={$t('q.highHandle')}
        aria-valuemin={q.min}
        aria-valuemax={q.max}
        aria-valuenow={hi}
        aria-valuetext={formatValue(hi, q.unit, $lang)}
        aria-disabled={disabled}
        onkeydown={(e) => key('hi', e)}
      ></div>
    </div>
    <div class="ends muted small">
      <span>{formatValue(q.min!, q.unit, $lang)}</span>
      <span>{formatValue(q.max!, q.unit, $lang)}</span>
    </div>
  {:else}
    <div class="typed">
      <label>
        <span class="label">{$t('q.low')}</span>
        <input class="text-input" inputmode="decimal" bind:value={loText} oninput={typed} {disabled} />
      </label>
      <label>
        <span class="label">{$t('q.high')}</span>
        <input class="text-input" inputmode="decimal" bind:value={hiText} oninput={typed} {disabled} />
      </label>
    </div>
    {#if !valid}<p class="warn">{$t('q.invalidRange')}</p>{/if}
  {/if}

  <div class="row small">
    <span class="muted">{limitText}</span>
    <span class="spacer"></span>
    {#if !disabled}
      <button class="btn-ghost link" onclick={mode === 'slider' ? toTyping : toSlider}>
        {mode === 'slider' ? $t('q.typeRange') : $t('q.useSlider')}
      </button>
    {/if}
  </div>
  {#if tooWide}<p class="warn" role="alert">⚠ {$t('q.tooWide')}</p>{/if}
</div>

<style>
  .ballpark {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .readout {
    text-align: center;
    font-size: 1.5rem;
    font-weight: 800;
    color: var(--gold);
    font-variant-numeric: tabular-nums;
  }
  .track,
  .track * {
    user-select: none;
    -webkit-user-select: none;
    -webkit-user-drag: none;
    -webkit-touch-callout: none;
  }
  .track {
    position: relative;
    height: 56px;
    touch-action: none;
    margin: 0 40px;
  }
  .rail,
  .fill {
    position: absolute;
    top: 50%;
    height: 10px;
    margin-top: -5px;
    border-radius: 999px;
  }
  .rail {
    left: -40px;
    right: -40px;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid var(--line);
  }
  .fill {
    background: var(--gold);
    min-width: 4px;
  }
  .handle {
    position: absolute;
    top: 50%;
    width: 38px;
    height: 48px;
    margin-top: -24px;
    background: linear-gradient(180deg, #fff6d8, #f0d78a);
    border: 3px solid var(--gold-2);
    box-shadow: 0 3px 8px rgba(0, 0, 0, 0.5);
  }
  .handle.lo {
    transform: translateX(-100%);
    border-radius: 24px 4px 4px 24px;
  }
  .handle.hi {
    border-radius: 4px 24px 24px 4px;
  }
  .handle::after {
    content: '';
    position: absolute;
    top: 12px;
    bottom: 12px;
    width: 3px;
    border-radius: 2px;
    background: var(--gold-2);
  }
  .handle.lo::after {
    right: 6px;
  }
  .handle.hi::after {
    left: 6px;
  }
  .fill {
    cursor: grab;
  }
  .disabled .handle {
    opacity: 0.7;
  }
  .ends {
    display: flex;
    justify-content: space-between;
  }
  .typed {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .warn {
    color: #ffd2cc;
    background: var(--wrong-bg);
    border-radius: 10px;
    padding: 6px 10px;
    margin: 0;
    font-weight: 600;
  }
  .link {
    background: none;
    border: none;
    text-decoration: underline;
    color: var(--gold);
  }
</style>
