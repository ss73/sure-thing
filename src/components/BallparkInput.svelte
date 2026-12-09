<script lang="ts">
  import type { Question } from '../lib/engine/types';
  import { formatNumber, formatRange, formatValue, guessStep, parseNumber, rangeFor, roundNice, spreadOptions, toPos, toValue } from '../lib/format';
  import { haptics } from '../lib/haptics';
  import { lang, t } from '../lib/i18n';

  let {
    q,
    solo = false,
    disabled = false,
    onchange,
  }: {
    q: Question;
    /** Solo play offers only spreads within the width limit; in group games the narrowest range wins. */
    solo?: boolean;
    disabled?: boolean;
    onchange: (range: [number, number] | null) => void;
  } = $props();

  const spreads = $derived(spreadOptions(q, solo));
  // The parent re-creates this component for every question, so the guess starts once:
  // in the middle of the slider, with the middle spread.
  const start = () => ({ guess: toValue(q, 0.5), idx: Math.floor(spreadOptions(q, solo).length / 2) });
  let guess = $state(start().guess);
  let spreadIdx = $state(start().idx);
  let typing = $state(false);
  let typed = $state('');
  let input = $state<HTMLInputElement>();

  const spread = $derived(spreads[spreadIdx]);
  const range = $derived(rangeFor(q, guess, spread));

  $effect(() => {
    onchange([range[0], range[1]]);
  });

  const clamp = (v: number) => Math.max(q.min!, Math.min(q.max!, v));

  function setGuess(v: number) {
    if (Number.isFinite(v)) guess = clamp(roundNice(q, v));
  }

  // ---- − and + buttons: tap for one step, hold to repeat, faster the longer it's held ----
  let timer: ReturnType<typeof setTimeout> | undefined;

  function bump(dir: 1 | -1, mult = 1) {
    // Going down from a power of ten uses the smaller step below it (1,000,000 → 990,000).
    const step = guessStep(q, dir < 0 ? guess * 0.999999 : guess) * mult;
    setGuess(guess + dir * step);
  }

  function startHold(dir: 1 | -1, e: PointerEvent) {
    if (disabled) return;
    e.preventDefault();
    bump(dir);
    let n = 0;
    const tick = (delay: number) => {
      timer = setTimeout(() => {
        n++;
        bump(dir, n > 25 ? 10 : 1);
        tick(n > 6 ? 45 : 110);
      }, delay);
    };
    tick(400);
  }

  function stopHold() {
    clearTimeout(timer);
    timer = undefined;
  }

  // ---- typing the guess ----
  function startTyping() {
    if (disabled) return;
    typed = formatNumber(guess, $lang, q.unit);
    typing = true;
    queueMicrotask(() => {
      input?.focus();
      input?.select();
    });
  }

  function commitTyping() {
    setGuess(parseNumber(typed, $lang));
    typing = false;
  }

  function pickSpread(i: number) {
    if (disabled || i === spreadIdx) return;
    spreadIdx = i;
    haptics.tap();
  }

  const widthUnit = $derived(q.unit === 'year' ? 'years' : q.unit);
  function spreadLabel(s: number): string {
    if (q.scale === 'log') return `×${formatNumber(s, $lang)}`;
    if (s === 0) return $t('q.exact');
    return `±${formatValue(s, widthUnit, $lang)}`;
  }

  const SLIDER_STEPS = 1000;
</script>

<div class="ballpark" class:disabled>
  <div class="label">{$t('q.guess')}</div>
  <div class="guess-row">
    <button
      class="step"
      aria-label={$t('q.guessDown')}
      {disabled}
      onpointerdown={(e) => startHold(-1, e)}
      onpointerup={stopHold}
      onpointerleave={stopHold}
      onpointercancel={stopHold}
      onclick={(e) => e.detail === 0 && bump(-1)}
      oncontextmenu={(e) => e.preventDefault()}>−</button
    >
    {#if typing}
      <input
        class="text-input guess-input"
        inputmode="decimal"
        enterkeyhint="done"
        aria-label={$t('q.guess')}
        bind:this={input}
        bind:value={typed}
        onblur={commitTyping}
        onkeydown={(e) => e.key === 'Enter' && input?.blur()}
      />
    {:else}
      <button class="guess" onclick={startTyping} {disabled} aria-label="{$t('q.guess')}: {formatValue(guess, q.unit, $lang)}. {$t('q.tapToType')}">
        {formatValue(guess, q.unit, $lang)}
      </button>
    {/if}
    <button
      class="step"
      aria-label={$t('q.guessUp')}
      {disabled}
      onpointerdown={(e) => startHold(1, e)}
      onpointerup={stopHold}
      onpointerleave={stopHold}
      onpointercancel={stopHold}
      onclick={(e) => e.detail === 0 && bump(1)}
      oncontextmenu={(e) => e.preventDefault()}>+</button
    >
  </div>

  <div class="track">
    <div class="rail"></div>
    <div class="band" style="left:{toPos(q, range[0]) * 100}%; width:{(toPos(q, range[1]) - toPos(q, range[0])) * 100}%"></div>
    <input
      type="range"
      min="0"
      max={SLIDER_STEPS}
      step="1"
      value={Math.round(toPos(q, guess) * SLIDER_STEPS)}
      oninput={(e) => setGuess(toValue(q, Number(e.currentTarget.value) / SLIDER_STEPS))}
      aria-label={$t('q.guess')}
      aria-valuetext={formatValue(guess, q.unit, $lang)}
      {disabled}
    />
  </div>
  <div class="ends muted small">
    <span>{formatValue(q.min!, q.unit, $lang)}</span>
    <span>{formatValue(q.max!, q.unit, $lang)}</span>
  </div>

  <div class="label" id="spread-label">{$t('q.spread')}</div>
  <div class="spreads" role="radiogroup" aria-labelledby="spread-label">
    {#each spreads as s, i (s)}
      <button class="chip" role="radio" aria-checked={i === spreadIdx} {disabled} onclick={() => pickSpread(i)}>{spreadLabel(s)}</button>
    {/each}
  </div>

  <div class="readout" aria-live="polite">
    <span class="muted small">{$t('q.yourRange')}</span>
    {formatRange(range[0], range[1], q.unit, $lang)}
  </div>
  {#if !solo}<p class="muted small note">{$t('q.narrowestWins')}</p>{/if}
</div>

<style>
  .ballpark {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .ballpark button,
  .track {
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .guess-row {
    display: grid;
    grid-template-columns: 56px 1fr 56px;
    gap: 10px;
    align-items: center;
  }
  .step {
    height: 56px;
    border-radius: 16px;
    border: 2px solid var(--gold-2);
    background: linear-gradient(180deg, #fff6d8, #f0d78a);
    color: var(--ink);
    font-size: 1.9rem;
    font-weight: 800;
    line-height: 1;
    touch-action: manipulation;
  }
  .step:active:not([disabled]) {
    transform: translateY(1px);
    filter: brightness(0.95);
  }
  .guess,
  .guess-input {
    height: 56px;
    font-size: 1.6rem;
    font-weight: 800;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .guess {
    border-radius: 14px;
    border: 1px dashed var(--line);
    background: rgba(0, 0, 0, 0.25);
    color: var(--gold);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .track {
    position: relative;
    height: 40px;
    margin-top: 4px;
  }
  .rail,
  .band {
    position: absolute;
    top: 50%;
    border-radius: 999px;
    pointer-events: none;
  }
  .rail {
    height: 10px;
    margin-top: -5px;
    left: 0;
    right: 0;
    background: rgba(0, 0, 0, 0.4);
    border: 1px solid var(--line);
  }
  /* Taller than the knob, so even a narrow range shows either side of it. */
  .band {
    height: 38px;
    margin-top: -19px;
    border-radius: 10px;
    background: var(--gold);
    opacity: 0.35;
    min-width: 6px;
  }
  input[type='range'] {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    background: transparent;
    -webkit-appearance: none;
    appearance: none;
    touch-action: pan-y;
  }
  input[type='range']::-webkit-slider-runnable-track {
    background: transparent;
    height: 100%;
  }
  input[type='range']::-moz-range-track {
    background: transparent;
  }
  input[type='range']::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 30px;
    height: 30px;
    margin-top: 5px;
    border-radius: 50%;
    background: radial-gradient(circle at 40% 35%, #fff6d8, #f0d78a);
    border: 3px solid var(--gold-2);
    box-shadow: 0 3px 8px rgba(0, 0, 0, 0.5);
  }
  input[type='range']::-moz-range-thumb {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: radial-gradient(circle at 40% 35%, #fff6d8, #f0d78a);
    border: 3px solid var(--gold-2);
  }
  .ends {
    display: flex;
    justify-content: space-between;
    margin-top: -4px;
  }
  .spreads {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(72px, 1fr));
    gap: 8px;
  }
  .chip {
    min-height: 44px;
    padding: 6px 4px;
    font-size: 0.95rem;
    white-space: nowrap;
    border-radius: 999px;
    border: 2px solid var(--line);
    background: rgba(0, 0, 0, 0.25);
    color: var(--text);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .chip[aria-checked='true'] {
    background: var(--gold);
    border-color: var(--gold-2);
    color: var(--ink);
  }
  .readout {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 6px;
    font-size: 1.35rem;
    font-weight: 800;
    color: var(--gold);
    font-variant-numeric: tabular-nums;
  }
  .note {
    margin: 0;
    text-align: center;
  }
  .disabled .step,
  .disabled .chip,
  .disabled input[type='range'] {
    opacity: 0.6;
  }
</style>
