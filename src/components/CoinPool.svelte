<script lang="ts">
  import { t } from '../lib/i18n';
  import Coin from './Coin.svelte';

  let {
    pool,
    coins,
    selected = null,
    disabled = false,
    onpick,
  }: {
    /** Every coin of the game, e.g. 1–10 once, twice or three times. */
    pool: number[];
    /** Unused coins. */
    coins: number[];
    selected?: number | null;
    disabled?: boolean;
    onpick?: (v: number) => void;
  } = $props();

  const values = $derived([...new Set(pool)].sort((a, b) => a - b));
  const sets = $derived(pool.length / Math.max(1, values.length));
  const left = (v: number) => coins.filter((c) => c === v).length;
</script>

<div class="pool" role="group" aria-label={$t('q.coins')}>
  {#each values as v (v)}
    {@const n = left(v)}
    <button
      class="slot"
      class:selected={selected === v}
      class:used={n === 0}
      disabled={disabled || n === 0}
      aria-pressed={selected === v}
      aria-label={$t('q.coinLabel', { n: v, left: n })}
      onclick={() => onpick?.(v)}
    >
      <Coin value={v} size={52} />
      {#if sets > 1 && n > 0}<span class="badge" aria-hidden="true">×{n}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .pool {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 6px;
    justify-items: center;
  }
  .slot {
    position: relative;
    background: none;
    border: none;
    padding: 4px;
    min-width: 56px;
    min-height: 60px;
    border-radius: 50%;
    transition: transform 0.15s ease, filter 0.2s ease;
  }
  .slot.selected {
    transform: translateY(-8px) scale(1.08);
    filter: drop-shadow(0 0 8px var(--gold)) drop-shadow(0 0 2px var(--gold));
  }
  .slot.used {
    filter: grayscale(1);
    opacity: 0.28;
  }
  .badge {
    position: absolute;
    right: -2px;
    bottom: 0;
    background: var(--ink);
    color: var(--gold);
    border: 1px solid var(--gold);
    font-size: 0.72rem;
    font-weight: 800;
    border-radius: 999px;
    padding: 0 5px;
  }
</style>
