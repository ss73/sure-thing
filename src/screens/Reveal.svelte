<script lang="ts">
  import { onMount } from 'svelte';
  import Coin from '../components/Coin.svelte';
  import GameBar from '../components/GameBar.svelte';
  import { bank, currentNode } from '../lib/app';
  import { ranking } from '../lib/engine/rules';
  import { answerLabel, correctLabel } from '../lib/format';
  import { lang, t } from '../lib/i18n';
  import type { Snapshot } from '../lib/net/node';
  import { haptics } from '../lib/haptics';
  import { sound } from '../lib/sound';

  let { snap }: { snap: Snapshot } = $props();
  const s = $derived(snap.state!);
  const result = $derived(s.results[s.index]);
  const q = $derived(bank.get(result.qid));
  const text = $derived(bank.textFor(result.qid, [$lang, s.settings.lang]));
  const mine = $derived(result.bets.find((b) => b.pid === snap.me.id));
  const isHost = $derived(snap.role === 'host');
  const last = $derived(s.index + 1 >= s.qids.length);
  const hostName = $derived(s.players.find((p) => p.id === s.hostId)?.name ?? '');
  const group = $derived(s.mode === 'group');
  const player = (id: string) => s.players.find((p) => p.id === id)!;
  const rows = $derived(ranking(s));

  onMount(() => {
    if (mine?.correct) {
      sound.win();
      haptics.right();
    } else {
      sound.lose();
      haptics.wrong();
    }
  });

  function change(b: { correct: boolean; held: boolean; coin: number; delta: number; penalty: number }): string {
    if (b.correct) return $t('reveal.won', { n: b.delta });
    if (b.penalty) return $t('reveal.lost', { n: b.penalty });
    if (b.held) return $t('reveal.heldCoin', { n: b.coin });
    return $t('reveal.lostCoin', { n: b.coin });
  }
</script>

<main class="screen">
  <GameBar title={$t('q.counter', { n: s.index + 1, total: s.qids.length })} score={player(snap.me.id)?.score ?? 0} />

  {#if q}
    <section class="panel question">
      <p class="qtext" lang={text?.lang}>{text?.t.text}</p>
      <div class="answer-card">
        <span class="label">{$t('reveal.answer')}</span>
        <span class="answer" lang={text?.lang}>{correctLabel(q, text?.t, $lang)}</span>
      </div>
      {#if text?.t.explanation}<p class="explain" lang={text.lang}>{text.t.explanation}</p>{/if}
    </section>

    {#if mine}
      <section class="mine" class:right={mine.correct} class:wrong={!mine.correct && !mine.held} class:held={mine.held} role="status">
        <Coin value={mine.coin} size={60} />
        <div>
          <div class="verdict">{mine.correct ? '✓ ' + $t(q.type === 'ballpark' && group ? 'reveal.narrowest' : 'reveal.right') : mine.missed ? $t('reveal.noAnswer') : mine.held ? '≈ ' + $t('reveal.held') : '✗ ' + $t('reveal.wrong')}</div>
          <div class="delta">{change(mine)}</div>
          {#if mine.penalty}<div class="small">{$t('reveal.penalty')}</div>{/if}
        </div>
      </section>
    {/if}

    {#if group}
      <section class="panel">
        <h2 class="label">{$t('reveal.bets')}</h2>
        <ul class="bets">
          {#each result.bets as b, i (b.pid)}
            {@const p = player(b.pid)}
            <li style="animation-delay:{i * 90}ms">
              <span class="dot c{p.color}" aria-hidden="true"></span>
              <div class="who">
                <div class="name">{p.id === snap.me.id ? $t('reveal.you') : p.name}</div>
                <div class="small muted" lang={text?.lang}>{answerLabel(q, text?.t, b.answer, $lang)}</div>
              </div>
              <Coin value={b.coin} size={34} />
              <span class="mark" class:right={b.correct} class:held={b.held}>
                {b.correct ? '✓' : b.held ? '≈' : '✗'}<span class="sr-only">{b.correct ? $t('reveal.right') : b.held ? $t('reveal.held') : $t('reveal.wrong')}</span>
              </span>
              <span class="pts" class:right={b.correct}>{b.correct ? $t('reveal.won', { n: b.delta }) : b.penalty ? $t('reveal.lost', { n: b.penalty }) : '0'}</span>
            </li>
          {/each}
        </ul>
      </section>

      <section class="panel">
        <h2 class="label">{$t('reveal.scores')}</h2>
        <ol class="scores">
          {#each rows as r (r.player.id)}
            <li>
              <span class="place">{r.place}.</span>
              <span class="dot c{r.player.color}" aria-hidden="true"></span>
              <span class="name">{r.player.name}</span>
              <span class="spacer"></span>
              <strong>${r.score}</strong>
            </li>
          {/each}
        </ol>
      </section>
    {/if}
  {/if}

  <div class="spacer"></div>
  {#if isHost}
    <button class="btn btn-primary btn-block next" onclick={() => currentNode()?.next()}>
      {last ? $t('reveal.final') : $t('reveal.next')}
    </button>
  {:else}
    <p class="center muted">{$t('reveal.waitHost', { name: hostName })}</p>
  {/if}
</main>

<style>
  .qtext {
    font-weight: 600;
    color: var(--muted);
  }
  .answer-card {
    display: flex;
    flex-direction: column;
    background: rgba(0, 0, 0, 0.3);
    border: 2px solid var(--gold);
    border-radius: 12px;
    padding: 10px 14px;
    animation: flip 0.5s ease both;
  }
  @keyframes flip {
    from {
      transform: rotateX(90deg);
      opacity: 0;
    }
  }
  .answer-card .label {
    margin: 0;
  }
  .answer {
    font-size: 1.35rem;
    font-weight: 800;
    color: var(--gold);
  }
  .explain {
    margin: 12px 0 0;
  }
  .mine {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 16px;
    border-radius: var(--radius);
    border: 2px solid;
    animation: pop 0.45s cubic-bezier(0.2, 1.5, 0.4, 1) 0.2s both;
  }
  @keyframes pop {
    from {
      transform: scale(0.7);
      opacity: 0;
    }
  }
  .mine.right {
    background: var(--right-bg);
    border-color: var(--right);
  }
  .mine.held {
    background: rgba(0, 0, 0, 0.3);
    border-color: var(--gold);
  }
  .mark.held {
    color: var(--gold);
  }
  .mine.wrong {
    background: var(--wrong-bg);
    border-color: var(--wrong);
  }
  .verdict {
    font-size: 1.3rem;
    font-weight: 900;
  }
  .delta {
    font-weight: 700;
  }
  .bets,
  .scores {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .bets li {
    display: flex;
    align-items: center;
    gap: 10px;
    animation: slide 0.3s ease both;
  }
  @keyframes slide {
    from {
      transform: translateX(-16px);
      opacity: 0;
    }
  }
  .who {
    flex: 1;
    min-width: 0;
  }
  .name {
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mark {
    font-weight: 900;
    width: 20px;
    text-align: center;
    color: var(--wrong);
  }
  .mark.right,
  .pts.right {
    color: var(--right);
  }
  .pts {
    min-width: 52px;
    text-align: right;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }
  .scores li {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .place {
    width: 24px;
    color: var(--muted);
  }
  .next {
    position: sticky;
    bottom: max(12px, env(safe-area-inset-bottom));
  }
</style>
