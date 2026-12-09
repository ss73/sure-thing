<script lang="ts">
  /** A casino chip showing a coin value. */
  let { value, size = 56 }: { value: number; size?: number } = $props();

  const COLORS: Record<number, [string, string]> = {
    1: ['#e9e9e9', '#2b59c3'],
    2: ['#2b59c3', '#ffffff'],
    3: ['#2e9d4f', '#ffffff'],
    4: ['#d64545', '#ffffff'],
    5: ['#e57a1f', '#ffffff'],
    6: ['#7c3aed', '#ffffff'],
    7: ['#0d9488', '#ffffff'],
    8: ['#db2777', '#ffffff'],
    9: ['#262626', '#f5c542'],
    10: ['#d4a017', '#262626'],
  };
  const [body, stripe] = $derived(COLORS[value] ?? COLORS[1]);
</script>

<svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" class="coin">
  <circle cx="50" cy="52" r="47" fill="rgba(0,0,0,.35)" />
  <circle cx="50" cy="50" r="47" fill={body} />
  {#each [0, 60, 120, 180, 240, 300] as a (a)}
    <rect x="44" y="3" width="12" height="13" rx="2" fill={stripe} transform="rotate({a} 50 50)" />
  {/each}
  <circle cx="50" cy="50" r="33" fill="#fbf4e2" stroke={body} stroke-width="3" stroke-dasharray="5 4" />
  <text x="50" y="51" text-anchor="middle" dominant-baseline="central" font-weight="800"
    font-size={value >= 10 ? 27 : 32} fill="#1b1608" font-family="system-ui, sans-serif">${value}</text>
</svg>

<style>
  .coin {
    display: block;
    flex: none;
  }
</style>
