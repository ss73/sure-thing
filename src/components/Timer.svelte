<script lang="ts">
  import { onDestroy } from 'svelte';
  import { t } from '../lib/i18n';

  let { deadline, total }: { deadline: number | null; total: number } = $props();
  let now = $state(Date.now());
  const iv = setInterval(() => (now = Date.now()), 250);
  onDestroy(() => clearInterval(iv));

  const left = $derived(deadline === null ? null : Math.max(0, deadline - now));
  const secs = $derived(left === null ? 0 : Math.ceil(left / 1000));
  const frac = $derived(left === null || !total ? 0 : Math.min(1, left / (total * 1000)));
</script>

{#if left !== null}
  <div class="timer" class:urgent={secs <= 5} role="timer" aria-label={$t('q.timeLeft', { n: secs })}>
    <div class="bar" style="transform: scaleX({frac})"></div>
    <span class="num" aria-hidden="true">{secs}</span>
  </div>
{/if}

<style>
  .timer {
    position: relative;
    height: 22px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.35);
    overflow: hidden;
    border: 1px solid var(--line);
  }
  .bar {
    position: absolute;
    inset: 0;
    transform-origin: left;
    background: linear-gradient(90deg, var(--gold-2), var(--gold));
    transition: transform 0.25s linear;
  }
  .urgent .bar {
    background: linear-gradient(90deg, #b91c1c, #f87171);
  }
  .num {
    position: relative;
    display: block;
    text-align: center;
    font-weight: 800;
    font-size: 0.85rem;
    line-height: 20px;
    color: #fff;
    text-shadow: 0 1px 2px #000;
  }
</style>
