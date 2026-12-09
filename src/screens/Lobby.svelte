<script lang="ts">
  import GameBar from '../components/GameBar.svelte';
  import JoinCode from '../components/JoinCode.svelte';
  import PlayerList from '../components/PlayerList.svelte';
  import { currentNode } from '../lib/app';
  import { t } from '../lib/i18n';
  import type { Snapshot } from '../lib/net/node';

  let { snap }: { snap: Snapshot } = $props();
  const s = $derived(snap.state!);
  const isHost = $derived(snap.role === 'host');
  const hostName = $derived(s.players.find((p) => p.id === s.hostId)?.name ?? '');
</script>

<main class="screen">
  <GameBar title={$t('lobby.title')} />
  {#if isHost}
    <section class="panel">
      <JoinCode roomId={snap.roomId} secret={snap.secret} />
    </section>
  {/if}
  <section class="panel">
    <h2 class="label">{$t('lobby.players', { n: s.players.length })}</h2>
    <PlayerList players={s.players} me={snap.me.id} hostId={s.hostId} />
    {#if isHost && s.players.length < 2}<p class="muted small waiting">{$t('lobby.alone')}</p>{/if}
  </section>
  <div class="spacer"></div>
  {#if isHost}
    <button class="btn btn-primary btn-block" onclick={() => currentNode()?.toSetup()}>{$t('lobby.continue')}</button>
  {:else}
    <p class="center muted pulse">{$t('lobby.waitHost', { name: hostName })}</p>
  {/if}
</main>

<style>
  .waiting {
    margin: 10px 0 0;
  }
  .pulse {
    animation: pulse 1.6s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      opacity: 0.55;
    }
  }
</style>
