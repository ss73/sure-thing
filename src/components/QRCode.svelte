<script lang="ts">
  import qrcode from 'qrcode-generator';

  let { text, label }: { text: string; label: string } = $props();

  const svg = $derived.by(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  });
</script>

<div class="qr" role="img" aria-label={label}>
  {@html svg}
</div>

<style>
  .qr {
    background: #fff;
    border-radius: 12px;
    padding: 8px;
    width: min(260px, 70vw);
    aspect-ratio: 1;
    margin: 0 auto;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
  }
  .qr :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }
</style>
