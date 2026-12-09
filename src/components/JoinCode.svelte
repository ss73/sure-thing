<script lang="ts">
  import { joinUrl } from '../lib/app';
  import { t } from '../lib/i18n';
  import QRCode from './QRCode.svelte';

  let { roomId, secret }: { roomId: string; secret: string } = $props();
  const url = $derived(joinUrl(roomId, secret));
  let copied = $state(false);
  const canShare = typeof navigator.share === 'function';

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      prompt('', url);
    }
  }

  function share() {
    navigator.share({ title: 'Sure Thing', url }).catch(() => {});
  }
</script>

<div class="code" data-url={url}>
  <QRCode text={url} label={$t('lobby.code')} />
  <p class="muted center small">{$t('lobby.scan')}</p>
  <div class="row links">
    <button class="btn btn-ghost" onclick={copy}>{copied ? $t('lobby.copied') : $t('lobby.copy')}</button>
    {#if canShare}<button class="btn btn-ghost" onclick={share}>{$t('lobby.share')}</button>{/if}
  </div>
</div>

<style>
  .code {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .links {
    justify-content: center;
  }
  .links .btn {
    text-decoration: underline;
    color: var(--gold);
  }
</style>
