<script lang="ts">
  import { leaveGame } from '../lib/app';
  import { t } from '../lib/i18n';

  let { title, score = null }: { title: string; score?: number | null } = $props();

  function leave() {
    if (confirm($t('game.leaveConfirm'))) leaveGame();
  }
</script>

<header class="bar">
  <span class="title">{title}</span>
  <span class="spacer"></span>
  {#if score !== null}
    <span class="score" aria-label="{$t('q.score')}: ${score}"><span aria-hidden="true">${score}</span></span>
  {/if}
  <button class="btn btn-ghost leave" onclick={leave} aria-label={$t('game.leave')}>✕</button>
</header>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
  }
  .title {
    font-weight: 700;
    color: var(--muted);
    font-size: 0.95rem;
  }
  .score {
    background: var(--panel-strong);
    border: 2px solid var(--gold);
    color: var(--gold);
    font-weight: 800;
    padding: 4px 12px;
    border-radius: 999px;
    font-variant-numeric: tabular-nums;
  }
  .leave {
    font-size: 1.2rem;
    width: 44px;
    border: none;
  }
</style>
