<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { t } from '../lib/i18n';

  let { onresult, oncancel }: { onresult: (text: string) => void; oncancel: () => void } = $props();

  let video = $state<HTMLVideoElement>();
  let error = $state(false);
  let stream: MediaStream | null = null;
  let raf = 0;
  let done = false;

  type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> };

  onMount(async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video!.srcObject = stream;
      await video!.play();
    } catch {
      error = true;
      return;
    }
    let detector: Detector | null = null;
    const BD = (window as unknown as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
    if (BD) {
      try {
        if ((await BD.getSupportedFormats()).includes('qr_code')) detector = new BD({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
    }
    // iOS Safari has no BarcodeDetector: decode frames with jsQR instead.
    const jsQR = detector ? null : (await import('jsqr')).default;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const scan = async () => {
      if (done || !video) return;
      if (video.readyState >= 2 && video.videoWidth) {
        try {
          if (detector) {
            const codes = await detector.detect(video);
            if (codes[0]?.rawValue) return finish(codes[0].rawValue);
          } else if (jsQR) {
            const w = Math.min(640, video.videoWidth);
            const h = Math.round((video.videoHeight / video.videoWidth) * w);
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(video, 0, 0, w, h);
            const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
            if (code?.data) return finish(code.data);
          }
        } catch {
          /* try the next frame */
        }
      }
      raf = requestAnimationFrame(scan);
    };
    raf = requestAnimationFrame(scan);
  });

  function finish(text: string) {
    done = true;
    stop();
    onresult(text);
  }

  function stop() {
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((tr) => tr.stop());
    stream = null;
  }

  onDestroy(() => {
    done = true;
    stop();
  });
</script>

<div class="scanner">
  <h2>{$t('join.scanTitle')}</h2>
  {#if error}
    <p class="panel">{$t('join.noCamera')}</p>
  {:else}
    <div class="frame">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={video} playsinline muted></video>
      <div class="target" aria-hidden="true"></div>
    </div>
    <p class="muted center">{$t('join.scanHint')}</p>
  {/if}
  <button class="btn btn-secondary btn-block" onclick={oncancel}>{$t('join.cancel')}</button>
</div>

<style>
  .scanner {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .frame {
    position: relative;
    border-radius: var(--radius);
    overflow: hidden;
    background: #000;
    aspect-ratio: 1;
  }
  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .target {
    position: absolute;
    inset: 15%;
    border: 4px solid var(--gold);
    border-radius: 16px;
    box-shadow: 0 0 0 999px rgba(0, 0, 0, 0.35);
  }
</style>
