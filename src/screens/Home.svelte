<script lang="ts">
  import { createGame, manifest, playSolo, profile, updateReady } from '../lib/app';
  import { maxScore } from '../lib/engine/rules';
  import { UI_LANGUAGES, detectLang, t } from '../lib/i18n';
  import { hapticsSupported } from '../lib/haptics';
  import { iosHint, loadBests } from '../lib/storage';

  let { onscan, loadError }: { onscan: () => void; loadError: boolean } = $props();

  let busy = $state(false);
  let nameError = $state(false);
  const bests = loadBests();
  const bestRows = Object.entries(bests).sort((a, b) => Number(a[0]) - Number(b[0]));

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  let showIosHint = $state(isIOS && !standalone && !iosHint.done());

  function needName(): boolean {
    if ($profile.name.trim()) return false;
    nameError = true;
    document.getElementById('name')?.focus();
    return true;
  }

  async function create() {
    if (needName()) return;
    busy = true;
    try {
      await createGame();
    } finally {
      busy = false;
    }
  }

  function join() {
    if (needName()) return;
    onscan();
  }
</script>

<main class="screen">
  <header class="hero">
    <img src="favicon.svg" alt="" width="84" height="84" class="logo" />
    <h1>{$t('app.name')}</h1>
    <p class="tagline">{$t('app.tagline')}</p>
  </header>

  {#if $updateReady}
    <div class="panel row update" role="status">
      <span>{$t('home.update')}</span>
      <span class="spacer"></span>
      <button class="btn btn-secondary" onclick={() => $updateReady?.()}>{$t('home.updateNow')}</button>
    </div>
  {/if}

  {#if showIosHint}
    <div class="panel ios" role="note">
      <strong>{$t('ios.title')}</strong>
      <p>
        {#each $t('ios.body', { share: '\u0000' }).split('\u0000') as part, i (i)}
          {#if i > 0}
            <svg class="share" viewBox="0 0 24 24" role="img" aria-label={$t('ios.share')}>
              <path d="M12 3v12M7 8l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M5 11v9h14v-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
            </svg>
          {/if}{part}
        {/each}
      </p>
      <button class="btn btn-ghost" onclick={() => { iosHint.dismiss(); showIosHint = false; }}>{$t('ios.dismiss')}</button>
    </div>
  {/if}

  <section class="panel">
    <label for="name" class="label">{$t('home.name')}</label>
    <input
      id="name"
      class="text-input"
      maxlength="20"
      autocomplete="nickname"
      placeholder={$t('home.namePlaceholder')}
      bind:value={$profile.name}
      oninput={() => (nameError = false)}
      aria-invalid={nameError}
      aria-describedby={nameError ? 'name-error' : undefined}
    />
    {#if nameError}<p id="name-error" class="error small">{$t('home.nameNeeded')}</p>{/if}
  </section>

  {#if loadError}
    <p class="panel" role="alert">{$t('home.loadError')}</p>
  {:else if !$manifest}
    <p class="muted center" aria-live="polite">{$t('home.loading')}</p>
  {/if}

  <div class="actions">
    <button class="btn btn-primary btn-block" disabled={!$manifest} onclick={playSolo}>{$t('home.solo')}</button>
    <div class="two">
      <button class="btn btn-secondary" disabled={!$manifest || busy} onclick={create}>{$t('home.create')}</button>
      <button class="btn btn-secondary" disabled={!$manifest} onclick={join}>{$t('home.join')}</button>
    </div>
    <p class="muted small center">{$t('home.group')}</p>
  </div>

  <details class="panel">
    <summary>{$t('home.howTo')}</summary>
    <ol class="how">
      {#each [1, 2, 3, 4, 5] as i (i)}<li>{$t(`home.how${i}`)}</li>{/each}
    </ol>
  </details>

  {#if bestRows.length}
    <section class="panel">
      <h2 class="label">{$t('home.bests')}</h2>
      {#each bestRows as [len, score] (len)}
        <p class="best">{$t('home.best', { n: Number(len), score, max: maxScore(Number(len)) })}</p>
      {/each}
    </section>
  {/if}

  <section class="panel settings">
    <h2 class="label">{$t('home.settings')}</h2>
    <div class="row">
      <label for="lang">{$t('home.language')}</label>
      <span class="spacer"></span>
      <select
        id="lang"
        class="select"
        value={$profile.lang ?? detectLang()}
        onchange={(e) => ($profile.lang = (e.currentTarget as HTMLSelectElement).value)}
      >
        {#each UI_LANGUAGES as l (l)}<option value={l}>{$t(`lang.${l}`)}</option>{/each}
      </select>
    </div>
    <div class="row">
      <span id="sound-label">{$t('home.sound')}</span>
      <span class="spacer"></span>
      <button class="chip-toggle" aria-labelledby="sound-label" aria-pressed={$profile.sound} onclick={() => ($profile.sound = !$profile.sound)}>
        {$profile.sound ? $t('home.on') : $t('home.off')}
      </button>
    </div>
    {#if hapticsSupported}
      <div class="row">
        <span id="haptics-label">{$t('home.haptics')}</span>
        <span class="spacer"></span>
        <button class="chip-toggle" aria-labelledby="haptics-label" aria-pressed={$profile.haptics} onclick={() => ($profile.haptics = !$profile.haptics)}>
          {$profile.haptics ? $t('home.on') : $t('home.off')}
        </button>
      </div>
    {/if}
  </section>
</main>

<style>
  .hero {
    text-align: center;
    padding-top: 12px;
  }
  .logo {
    filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.4));
    animation: spin-in 0.9s cubic-bezier(0.2, 1.4, 0.4, 1) both;
  }
  @keyframes spin-in {
    from {
      transform: rotate(-200deg) scale(0.4);
      opacity: 0;
    }
  }
  h1 {
    font-size: 2.6rem;
    font-weight: 900;
    letter-spacing: -0.02em;
    margin: 8px 0 4px;
    color: var(--gold);
    text-shadow: 0 3px 0 #7a5a0c, 0 6px 14px rgba(0, 0, 0, 0.4);
  }
  .tagline {
    font-size: 1.1rem;
    font-style: italic;
    color: var(--muted);
  }
  .actions {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  summary {
    font-weight: 700;
    min-height: 32px;
    cursor: pointer;
  }
  .how {
    padding-left: 1.2rem;
    margin: 12px 0 0;
  }
  .how li {
    margin-bottom: 8px;
  }
  .best {
    margin: 0 0 4px;
  }
  .settings {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .select {
    min-height: 44px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.3);
    border: 2px solid var(--line);
    padding: 6px 10px;
  }
  .error {
    color: #ffd2cc;
    margin: 6px 0 0;
  }
  .ios p {
    margin: 6px 0 0;
  }
  .share {
    width: 1.2em;
    height: 1.2em;
    vertical-align: -0.2em;
    margin: 0 2px;
    color: #7cc4ff;
  }
  .update {
    border-color: var(--gold);
  }
</style>
