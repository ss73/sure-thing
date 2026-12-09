<script lang="ts">
  import GameBar from '../components/GameBar.svelte';
  import JoinCode from '../components/JoinCode.svelte';
  import PlayerList from '../components/PlayerList.svelte';
  import { bank, currentNode, manifest, rememberSettings } from '../lib/app';
  import { maxScore } from '../lib/engine/rules';
  import type { GameLength, Settings } from '../lib/engine/types';
  import { lang, t } from '../lib/i18n';
  import type { Snapshot } from '../lib/net/node';
  import { loadSeen } from '../lib/storage';

  let { snap }: { snap: Snapshot } = $props();
  const s = $derived(snap.state!);
  const set = $derived(s.settings);
  const isHost = $derived(snap.role === 'host');
  const solo = $derived(s.mode === 'solo');
  const hostName = $derived(s.players.find((p) => p.id === s.hostId)?.name ?? '');
  let showQr = $state(false);
  let starting = $state(false);
  let failed = $state(false);

  const TIMERS = [0, 15, 30, 45, 60];

  function update(patch: Partial<Settings>) {
    if (!isHost) return;
    failed = false;
    currentNode()?.updateSettings(patch);
  }

  function toggleCategory(id: string) {
    const cats = set.categories.includes(id) ? set.categories.filter((c) => c !== id) : [...set.categories, id];
    update({ categories: cats });
  }

  async function start() {
    starting = true;
    failed = false;
    rememberSettings(set);
    const ok = await currentNode()?.start(loadSeen());
    starting = false;
    if (!ok) failed = true;
  }

  const catName = (id: string) => bank.categoryName(id, $lang);
</script>

<main class="screen">
  <GameBar title={$t('setup.title')} />

  {#if !isHost}
    <p class="panel center">{$t('setup.waiting', { name: hostName })}</p>
  {/if}

  <section class="panel">
    <h2 class="label" id="cats">{$t('setup.categories')}</h2>
    <div class="chips-row" role="group" aria-labelledby="cats">
      {#each $manifest?.categories ?? [] as c (c.id)}
        {@const on = set.categories.includes(c.id)}
        <button
          class="chip-toggle"
          aria-pressed={on}
          disabled={!isHost || (!on && set.categories.length >= 5)}
          onclick={() => toggleCategory(c.id)}>{catName(c.id)}</button>
      {/each}
    </div>
    {#if !set.categories.length}<p class="small warn">{$t('setup.pickCategory')}</p>{/if}
  </section>

  <section class="panel">
    <h2 class="label" id="len">{$t('setup.length')}</h2>
    <div class="chips-row" role="group" aria-labelledby="len">
      {#each [10, 20, 30] as n (n)}
        <button class="chip-toggle wide" aria-pressed={set.length === n} disabled={!isHost} onclick={() => update({ length: n as GameLength })}>{n}</button>
      {/each}
    </div>
    <p class="small muted coins">{$t('setup.coins', { sets: set.length / 10, max: maxScore(set.length) })}</p>
  </section>

  {#if ($manifest?.languages.length ?? 0) > 1}
    <section class="panel">
      <h2 class="label" id="qlang">{$t('setup.qlang')}</h2>
      <div class="chips-row" role="group" aria-labelledby="qlang">
        {#each $manifest?.languages ?? [] as l (l)}
          <button class="chip-toggle" aria-pressed={set.lang === l} disabled={!isHost} onclick={() => update({ lang: l })}>{$t(`lang.${l}`)}</button>
        {/each}
      </div>
    </section>
  {/if}

  <section class="panel">
    <h2 class="label" id="timer">{$t('setup.timer')}</h2>
    <div class="chips-row" role="group" aria-labelledby="timer">
      {#each TIMERS as n (n)}
        <button class="chip-toggle" aria-pressed={set.timer === n} disabled={!isHost} onclick={() => update({ timer: n })}>
          {n ? $t('setup.seconds', { n }) : $t('setup.timerOff')}
        </button>
      {/each}
    </div>
  </section>

  <section class="panel row">
    <div>
      <div id="pen" class="strong">{$t('setup.penalty')}</div>
      <div class="small muted">{$t('setup.penaltyHelp')}</div>
    </div>
    <span class="spacer"></span>
    <button class="chip-toggle" aria-labelledby="pen" aria-pressed={set.penalty} disabled={!isHost} onclick={() => update({ penalty: !set.penalty })}>
      {set.penalty ? $t('home.on') : $t('home.off')}
    </button>
  </section>

  {#if !solo}
    <section class="panel">
      <h2 class="label">{$t('lobby.players', { n: s.players.length })}</h2>
      <PlayerList players={s.players} me={snap.me.id} hostId={s.hostId} />
      {#if isHost}
        {#if showQr}
          <div class="qr"><JoinCode roomId={snap.roomId} secret={snap.secret} /></div>
        {:else}
          <button class="btn btn-ghost" onclick={() => (showQr = true)}>{$t('setup.showQr')}</button>
        {/if}
      {/if}
    </section>
  {/if}

  {#if failed}<p class="panel" role="alert">{$t('setup.noQuestions')}</p>{/if}

  {#if isHost}
    <div class="actions">
      <button class="btn btn-primary btn-block" disabled={!set.categories.length || starting} onclick={start}>
        {starting ? $t('setup.starting') : $t('setup.start')}
      </button>
      {#if !solo}
        <button class="btn btn-ghost" onclick={() => currentNode()?.backToLobby()}>{$t('setup.back')}</button>
      {/if}
    </div>
  {/if}
</main>

<style>
  .wide {
    min-width: 64px;
  }
  .coins {
    margin: 10px 0 0;
  }
  .strong {
    font-weight: 700;
  }
  .warn {
    color: #ffd2cc;
    margin: 8px 0 0;
  }
  .qr {
    margin-top: 12px;
  }
  .actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    position: sticky;
    bottom: max(12px, env(safe-area-inset-bottom));
  }
</style>
