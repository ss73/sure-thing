<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import ConfirmDialog from './components/ConfirmDialog.svelte';
  import Scanner from './components/Scanner.svelte';
  import {
    confirmLeave,
    joinGame,
    leaveGame,
    loadManifest,
    manifest,
    parseJoinHash,
    pendingJoin,
    profile,
    resumeSession,
    snap,
    watchVisibility,
  } from './lib/app';
  import { lang, t } from './lib/i18n';
  import { HANDOVER_MS, HANDOVER_STEP_MS } from './lib/net/node';
  import { sessionStore } from './lib/storage';
  import Final from './screens/Final.svelte';
  import Home from './screens/Home.svelte';
  import Lobby from './screens/Lobby.svelte';
  import Question from './screens/Question.svelte';
  import Reveal from './screens/Reveal.svelte';
  import Setup from './screens/Setup.svelte';

  let scanning = $state(false);
  let loadError = $state(false);
  let joinName = $state($profile.name);
  let now = $state(Date.now());
  const clock = setInterval(() => (now = Date.now()), 1000);
  onDestroy(() => clearInterval(clock));

  function readHash() {
    const j = parseJoinHash(location.hash);
    if (!j) return;
    history.replaceState(null, '', location.pathname + location.search);
    const s = $snap;
    if (s && s.roomId === j[0]) return; // already in that game
    if (s) leaveGame();
    pendingJoin.set(j);
    scanning = false;
  }

  onMount(async () => {
    document.documentElement.lang = $lang;
    const j = parseJoinHash(location.hash);
    const saved = sessionStore.load();
    // A join link for another game wins over an unfinished session.
    if (!j || saved?.roomId === j[0]) await resumeSession();
    readHash();
    window.addEventListener('hashchange', readHash);
    watchVisibility();
    await loadManifest();
    loadError = !$manifest;
  });

  $effect(() => {
    document.documentElement.lang = $lang;
  });

  function scanned(text: string) {
    scanning = false;
    try {
      const j = parseJoinHash(new URL(text).hash);
      if (j) pendingJoin.set(j);
    } catch {
      /* not a join link */
    }
  }

  function confirmJoin() {
    if (!joinName.trim() || !$pendingJoin) return;
    $profile.name = joinName.trim();
    const [room, secret] = $pendingJoin;
    void joinGame(room, secret);
  }

  const s = $derived($snap);
  const gs = $derived(s?.state ?? null);
  const inGame = $derived(!!gs && gs.players.some((p) => p.id === s!.me.id));
  const hostName = $derived(gs?.players.find((p) => p.id === gs.hostId)?.name ?? '');

  /** Who takes over if the host doesn't come back, and in how many seconds. */
  const handover = $derived.by(() => {
    if (!s?.hostLostAt || !gs) return null;
    const candidates = gs.players
      .filter((p) => p.id !== gs.hostId && (p.connected || p.id === s.me.id))
      .sort((a, b) => a.order - b.order);
    const waited = now - s.hostLostAt;
    let k = 0;
    while (k < candidates.length - 1 && waited >= HANDOVER_MS + k * HANDOVER_STEP_MS + 3000) k++;
    const next = candidates[k];
    const secs = Math.max(0, Math.ceil((HANDOVER_MS + k * HANDOVER_STEP_MS - waited) / 1000));
    return next ? { you: next.id === s.me.id, name: next.name, secs } : null;
  });
</script>

{#if !s}
  {#if scanning}
    <main class="screen"><Scanner onresult={scanned} oncancel={() => (scanning = false)} /></main>
  {:else if $pendingJoin}
    <main class="screen join">
      <img src="favicon.svg" alt="" width="64" height="64" class="logo" />
      <h1>{$t('join.title')}</h1>
      <form class="panel" onsubmit={(e) => { e.preventDefault(); confirmJoin(); }}>
        <label for="jname" class="label">{$t('home.name')}</label>
        <input id="jname" class="text-input" maxlength="20" autocomplete="nickname" bind:value={joinName} placeholder={$t('home.namePlaceholder')} />
        <button class="btn btn-primary btn-block go" type="submit" disabled={!joinName.trim()}>{$t('join.button')}</button>
      </form>
      <button class="btn btn-ghost" onclick={() => pendingJoin.set(null)}>{$t('join.back')}</button>
    </main>
  {:else}
    <Home onscan={() => (scanning = true)} {loadError} />
  {/if}
{:else if s.status === 'rejected'}
  <main class="screen center msg">
    <h1>{$t('join.title')}</h1>
    <p class="panel" role="alert">{$t(`join.rejected.${s.rejectReason}`)}</p>
    <button class="btn btn-secondary" onclick={leaveGame}>{$t('join.back')}</button>
  </main>
{:else if !inGame}
  <main class="screen center msg">
    <div class="spinner" aria-hidden="true"></div>
    <p aria-live="polite">{gs ? $t('join.joining') : $t('join.connecting')}</p>
    {#if s.noHostHint}<p class="panel small" role="alert">{$t('join.noHost')}</p>{/if}
    <button class="btn btn-ghost" onclick={leaveGame}>{$t('join.back')}</button>
  </main>
{:else if gs!.phase === 'lobby'}
  <Lobby snap={s} />
{:else if gs!.phase === 'setup'}
  <Setup snap={s} />
{:else if gs!.phase === 'question'}
  {#key gs!.tok}<Question snap={s} />{/key}
{:else if gs!.phase === 'reveal'}
  {#key gs!.index}<Reveal snap={s} />{/key}
{:else if gs!.phase === 'final'}
  {#key gs!.gameId}<Final snap={s} />{/key}
{/if}

{#if s?.hostLostAt && gs && gs.phase !== 'final'}
  <div class="overlay" role="alertdialog" aria-modal="true" aria-labelledby="paused">
    <div class="panel box">
      <h2 id="paused">{$t('game.paused')}</h2>
      <p>{$t('game.hostLost', { name: hostName })}</p>
      {#if handover}
        <p class="muted">
          {#if handover.secs === 0}{$t('game.handoverSoon')}
          {:else if handover.you}{$t('game.handoverYou', { n: handover.secs })}
          {:else}{$t('game.handover', { n: handover.secs, next: handover.name })}{/if}
        </p>
      {/if}
      <div class="spinner" aria-hidden="true"></div>
      <button class="btn btn-ghost" onclick={() => confirmLeave()}>{$t('game.leave')}</button>
    </div>
  </div>
{/if}

<ConfirmDialog />

<style>
  .join {
    justify-content: center;
    text-align: center;
  }
  .join h1 {
    color: var(--gold);
    font-size: 2rem;
  }
  .join form {
    text-align: left;
  }
  .logo {
    margin: 0 auto;
  }
  .go {
    margin-top: 14px;
  }
  .msg {
    justify-content: center;
    align-items: center;
  }
  .spinner {
    width: 48px;
    height: 48px;
    margin: 12px auto;
    border-radius: 50%;
    border: 6px dashed var(--gold);
    animation: spin 2.4s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.7);
    display: grid;
    place-items: center;
    padding: 24px;
    z-index: 10;
  }
  .box {
    background: var(--felt-3);
    max-width: 420px;
    text-align: center;
  }
</style>
