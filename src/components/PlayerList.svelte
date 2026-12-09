<script lang="ts">
  import type { Player } from '../lib/engine/types';
  import { t } from '../lib/i18n';

  let {
    players,
    me,
    hostId,
    locked = null,
  }: { players: Player[]; me: string; hostId: string; locked?: string[] | null } = $props();
</script>

<ul class="players">
  {#each players as p (p.id)}
    <li class:offline={!p.connected}>
      <span class="dot c{p.color}" aria-hidden="true"></span>
      <span class="name">{p.name}</span>
      {#if p.id === me}<span class="tag">{$t('lobby.you')}</span>{/if}
      {#if p.id === hostId}<span class="tag host">{$t('lobby.host')}</span>{/if}
      <span class="spacer"></span>
      {#if !p.connected}
        <span class="status small">{$t('lobby.offline')}</span>
      {:else if locked}
        {#if locked.includes(p.id)}
          <span class="status lock" aria-label={$t('q.locked')}>✓ {$t('q.locked')}</span>
        {:else}
          <span class="status small muted" aria-hidden="true">…</span>
        {/if}
      {/if}
    </li>
  {/each}
</ul>

<style>
  .players {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
  }
  .offline {
    opacity: 0.6;
  }
  .name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tag {
    font-size: 0.72rem;
    font-weight: 700;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 1px 8px;
    color: var(--muted);
  }
  .tag.host {
    border-color: var(--gold);
    color: var(--gold);
  }
  .status.lock {
    color: var(--right);
    font-weight: 700;
    font-size: 0.9rem;
  }
</style>
