<script lang="ts">
  import BallparkInput from '../components/BallparkInput.svelte';
  import Coin from '../components/Coin.svelte';
  import CoinPool from '../components/CoinPool.svelte';
  import GameBar from '../components/GameBar.svelte';
  import PlayerList from '../components/PlayerList.svelte';
  import Timer from '../components/Timer.svelte';
  import { bank, currentNode } from '../lib/app';
  import { makePool } from '../lib/engine/rules';
  import { optionOrder } from '../lib/engine/select';
  import type { Answer } from '../lib/engine/types';
  import { answerLabel, formatValue } from '../lib/format';
  import { lang, t } from '../lib/i18n';
  import type { Snapshot } from '../lib/net/node';
  import { haptics } from '../lib/haptics';
  import { sound } from '../lib/sound';

  let { snap }: { snap: Snapshot } = $props();
  const s = $derived(snap.state!);
  const qid = $derived(s.qids[s.index]);
  const q = $derived(snap.ready ? bank.get(qid) : undefined);
  const text = $derived(q ? bank.textFor(qid, [$lang, s.settings.lang]) : undefined);
  const me = $derived(s.players.find((p) => p.id === snap.me.id)!);
  const pool = $derived(makePool(s.settings.length).slice(-s.qids.length));
  const order = $derived(optionOrder(s.gameId, qid));
  const isLocked = $derived(s.locked.includes(snap.me.id) || snap.myBet?.tok === s.tok);
  const group = $derived(s.mode === 'group');
  const waitingFor = $derived(s.players.filter((p) => p.connected && !s.locked.includes(p.id)).length);

  let answer = $state<Answer>(null);
  let hasAnswer = $state(false);
  let coin = $state<number | null>(null);
  // No reset needed between questions: App re-creates this screen for each question ({#key tok}).
  let busy = $state(false);

  // With only one coin value left, it is chosen automatically.
  const values = $derived([...new Set(me?.coins ?? [])]);
  $effect(() => {
    if (values.length === 1 && coin !== values[0]) coin = values[0];
  });

  function pick(a: Answer) {
    answer = a;
    hasAnswer = a !== null;
    sound.chip();
    haptics.tap();
  }

  function pickCoin(v: number) {
    coin = v;
    sound.chip();
    haptics.tap();
  }

  async function lock() {
    if (!hasAnswer || coin === null || busy) return;
    busy = true;
    sound.lock();
    haptics.lock();
    // A plain copy: $state wraps arrays (ballpark ranges) in a proxy that can't be sent or cloned.
    const ok = await currentNode()?.lockIn($state.snapshot(answer), coin);
    if (!ok) busy = false;
  }

  const LETTERS = ['A', 'B', 'C', 'D'];
  const myBet = $derived(snap.myBet?.tok === s.tok ? snap.myBet : null);
</script>

<main class="screen">
  <GameBar title={q ? bank.categoryName(q.category, $lang) : ''} score={me?.score ?? 0} />
  <div class="meta row">
    <span class="muted small">{$t('q.counter', { n: s.index + 1, total: s.qids.length })}</span>
  </div>
  {#if s.settings.timer > 0}
    <Timer deadline={isLocked && !group ? null : snap.deadline} total={s.settings.timer} />
  {/if}

  {#if !q || !text}
    <p class="center muted">{$t('home.loading')}</p>
  {:else}
    <section class="question panel" aria-live="polite">
      <h1 class="qtext" lang={text.lang}>{text.t.text}</h1>
      {#if q.type === 'hl'}
        <p class="hl-prompt">{$t('q.hlPrompt', { ref: formatValue(q.reference_num!, q.unit, $lang) })}</p>
      {/if}
    </section>

    {#if isLocked && myBet}
      <section class="locked panel" role="status">
        <div class="stamp">{$t('q.locked')}</div>
        <div class="row bet">
          <Coin value={myBet.coin} size={64} />
          <span class="bet-answer">{answerLabel(q, text.t, myBet.answer, $lang)}</span>
        </div>
        {#if group}
          <p class="muted center">{s.collecting ? $t('q.revealing') : $t('q.waiting', { n: waitingFor })}</p>
        {/if}
      </section>
    {:else}
      <section class="answers" aria-label={$t('q.pickAnswer')}>
        {#if q.type === 'mc'}
          {#each order as i, k (i)}
            <button class="answer" aria-pressed={hasAnswer && answer === i} onclick={() => pick(i)} disabled={isLocked}
              aria-label={$t('q.optionLabel', { letter: LETTERS[k], text: text.t.options?.[i] ?? '' })}>
              <span class="letter" aria-hidden="true">{LETTERS[k]}</span>
              <span lang={text.lang}>{text.t.options?.[i]}</span>
            </button>
          {/each}
        {:else if q.type === 'tf'}
          <div class="two">
            <button class="answer big" aria-pressed={hasAnswer && answer === true} onclick={() => pick(true)}>✓ {$t('q.true')}</button>
            <button class="answer big" aria-pressed={hasAnswer && answer === false} onclick={() => pick(false)}>✗ {$t('q.false')}</button>
          </div>
        {:else if q.type === 'hl'}
          <div class="two">
            <button class="answer big" aria-pressed={hasAnswer && answer === 'higher'} onclick={() => pick('higher')}>▲ {$t('q.higher')}</button>
            <button class="answer big" aria-pressed={hasAnswer && answer === 'lower'} onclick={() => pick('lower')}>▼ {$t('q.lower')}</button>
          </div>
        {:else}
          <div class="panel">
            <BallparkInput {q} solo={!group} onchange={(r) => { answer = r; hasAnswer = r !== null; }} />
          </div>
        {/if}
      </section>

      <section class="coins panel">
        <h2 class="label">{values.length === 1 ? $t('q.lastCoin') : hasAnswer ? $t('q.pickCoin') : $t('q.coins')}</h2>
        <CoinPool {pool} coins={me?.coins ?? []} selected={coin} onpick={pickCoin} />
      </section>

      <button class="btn btn-primary btn-block lock" disabled={!hasAnswer || coin === null || busy} onclick={lock}>
        {#if coin !== null}<Coin value={coin} size={28} />{/if}
        {!hasAnswer ? $t('q.pickAnswer') : coin === null ? $t('q.pickCoin') : $t('q.lockIn')}
      </button>
    {/if}

    {#if group}
      <section class="panel">
        <h2 class="label">{$t('q.lockedIn', { n: s.locked.length, total: s.players.length })}</h2>
        <PlayerList players={s.players} me={snap.me.id} hostId={s.hostId} locked={s.locked} />
      </section>
    {/if}
  {/if}
</main>

<style>
  .meta {
    margin-top: -10px;
  }
  .question {
    background: var(--panel-strong);
  }
  .qtext {
    font-size: 1.35rem;
    font-weight: 700;
    margin: 0;
  }
  .hl-prompt {
    margin: 10px 0 0;
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--gold);
  }
  .answers {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .answer {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 56px;
    padding: 10px 14px;
    text-align: left;
    border-radius: 14px;
    border: 2px solid var(--line);
    background: rgba(255, 255, 255, 0.07);
    font-weight: 600;
    font-size: 1.05rem;
    transition: background 0.15s, border-color 0.15s, transform 0.1s;
  }
  .answer:active {
    transform: scale(0.98);
  }
  .answer.big {
    justify-content: center;
    font-size: 1.2rem;
    min-height: 72px;
  }
  .answer[aria-pressed='true'] {
    background: rgba(245, 197, 66, 0.22);
    border-color: var(--gold);
    box-shadow: 0 0 0 2px var(--gold) inset;
  }
  .letter {
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgba(0, 0, 0, 0.35);
    font-weight: 800;
    color: var(--gold);
  }
  .answer[aria-pressed='true'] .letter {
    background: var(--gold);
    color: var(--ink);
  }
  .lock {
    position: sticky;
    bottom: max(12px, env(safe-area-inset-bottom));
    z-index: 2;
  }
  .locked {
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    animation: drop 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
  }
  @keyframes drop {
    from {
      transform: translateY(-20px) scale(0.9);
      opacity: 0;
    }
  }
  .stamp {
    font-weight: 900;
    font-size: 1.4rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--gold);
  }
  .bet {
    gap: 14px;
  }
  .bet-answer {
    font-size: 1.15rem;
    font-weight: 700;
  }
  .locked p {
    margin: 0;
  }
</style>
