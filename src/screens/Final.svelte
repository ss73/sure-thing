<script lang="ts">
  import { onMount } from 'svelte';
  import DKCurve from '../components/DKCurve.svelte';
  import { currentNode, leaveGame } from '../lib/app';
  import { maxScore, ranking } from '../lib/engine/rules';
  import { playerVerdict } from '../lib/engine/verdict';
  import { t } from '../lib/i18n';
  import type { Snapshot } from '../lib/net/node';
  import { sound } from '../lib/sound';
  import { loadHistory, recordSolo } from '../lib/storage';

  let { snap }: { snap: Snapshot } = $props();
  const s = $derived(snap.state!);
  const rows = $derived(ranking(s));
  const solo = $derived(s.mode === 'solo');
  const isHost = $derived(snap.role === 'host');
  const hostName = $derived(s.players.find((p) => p.id === s.hostId)?.name ?? '');
  const max = $derived(maxScore(s.settings.length));
  const verdicts = $derived(new Map(s.players.map((p) => [p.id, playerVerdict(s, p.id)])));
  const winners = $derived(rows.filter((r) => r.place === 1));

  let previousBest = $state<number | null>(null);
  let ghosts = $state<number[]>([]);

  onMount(() => {
    sound.fanfare();
    if (s.mode === 'solo') {
      const me = s.players[0];
      ghosts = loadHistory()
        .filter((h) => h.gameId !== s.gameId)
        .slice(-8)
        .map((h) => h.p);
      previousBest = recordSolo({ gameId: s.gameId, length: s.settings.length, score: me.score, p: verdicts.get(me.id)!.p, at: Date.now() }).previousBest;
    }
  });

  function bestBet(pid: string): { coin: number; n: number } | null {
    let best: { coin: number; n: number; delta: number } | null = null;
    s.results.forEach((r, i) => {
      const b = r.bets.find((x) => x.pid === pid);
      if (b?.correct && (!best || b.delta > best.delta)) best = { coin: b.coin, n: i + 1, delta: b.delta };
    });
    return best;
  }

  const dots = $derived(
    s.players.map((p) => ({ name: p.name, p: verdicts.get(p.id)!.p, color: p.color, me: p.id === snap.me.id })),
  );
</script>

<main class="screen">
  <header class="head">
    <h1 class="label">{$t('final.title')}</h1>
    {#if solo}
      <p class="big">{$t('final.solo', { score: rows[0].score, max })}</p>
      {#if previousBest !== null && rows[0].score > previousBest}
        <p class="best">★ {$t('final.newBest')}</p>
      {:else if previousBest !== null}
        <p class="muted">{$t('final.best', { n: previousBest })}</p>
      {/if}
    {:else if winners.length > 1}
      <p class="big">{$t('final.tie')}</p>
    {:else if winners[0]?.player.id === snap.me.id}
      <p class="big">{$t('final.youWin')}</p>
    {:else}
      <p class="big">{$t('final.winner', { name: winners[0]?.player.name ?? '' })}</p>
    {/if}
  </header>

  {#if !solo}
    <section class="panel">
      <h2 class="label">{$t('final.ranking')}</h2>
      <ol class="ranking">
        {#each rows as r (r.player.id)}
          <li class:me={r.player.id === snap.me.id}>
            <span class="place">{$t('final.place', { n: r.place })}</span>
            <span class="dot c{r.player.color}" aria-hidden="true"></span>
            <span class="name">{r.player.name}</span>
            <span class="spacer"></span>
            <strong>{$t('final.pts', { n: r.score })}</strong>
          </li>
        {/each}
      </ol>
    </section>
  {/if}

  <section class="panel">
    <h2 class="label">{$t('final.curve')}</h2>
    <DKCurve {dots} ghosts={solo ? ghosts : []} />
    {#if solo && ghosts.length}<p class="small muted legend">◌ {$t('final.previous')}</p>{/if}
  </section>

  {#each rows as r (r.player.id)}
    {@const v = verdicts.get(r.player.id)!}
    {@const bb = bestBet(r.player.id)}
    <section class="panel verdict" class:me={r.player.id === snap.me.id}>
      {#if !solo}
        <div class="row"><span class="dot c{r.player.color}" aria-hidden="true"></span><strong>{r.player.name}</strong></div>
      {/if}
      <h3 class="zone">{$t(`zone.${v.zone}`)}</h3>
      <p class="muted">{$t(`zone.${v.zone}.desc`)}</p>
      <ul class="facts">
        <li>{$t('final.right', { n: v.correct, total: v.total })}</li>
        <li>{$t('final.coinSense', { pct: Math.round(v.c * 100) })}</li>
        {#if bb}<li>{$t('final.bestBet', { coin: bb.coin, n: bb.n })}</li>{/if}
      </ul>
    </section>
  {/each}

  <details class="panel">
    <summary>{$t('final.about')}</summary>
    <p class="small about">{$t('final.aboutBody')}</p>
  </details>

  <div class="actions">
    {#if isHost}
      <button class="btn btn-primary btn-block" onclick={() => currentNode()?.playAgain()}>{$t('final.playAgain')}</button>
    {:else}
      <p class="center muted">{$t('final.waitHost', { name: hostName })}</p>
    {/if}
    <button class="btn btn-secondary btn-block" onclick={leaveGame}>{$t('final.home')}</button>
  </div>
</main>

<style>
  .head {
    text-align: center;
    padding-top: 8px;
  }
  .big {
    font-size: 2.2rem;
    font-weight: 900;
    color: var(--gold);
    margin: 0;
    text-shadow: 0 3px 0 #7a5a0c;
    animation: pop 0.6s cubic-bezier(0.2, 1.5, 0.4, 1) both;
  }
  @keyframes pop {
    from {
      transform: scale(0.5);
      opacity: 0;
    }
  }
  .best {
    color: var(--gold);
    font-weight: 800;
    margin: 6px 0 0;
  }
  .ranking {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .ranking li {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 1.1rem;
  }
  .ranking li.me {
    font-weight: 800;
  }
  .place {
    min-width: 36px;
    color: var(--muted);
  }
  .verdict.me {
    border-color: var(--gold);
  }
  .zone {
    font-size: 1.25rem;
    color: var(--gold);
    margin: 6px 0 4px;
  }
  .facts {
    margin: 0;
    padding-left: 1.1rem;
  }
  .legend {
    margin: 6px 0 0;
  }
  summary {
    font-weight: 700;
    cursor: pointer;
    min-height: 32px;
  }
  .about {
    margin: 10px 0 0;
  }
  .actions {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
</style>
