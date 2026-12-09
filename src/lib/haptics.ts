/**
 * Haptic feedback. Android: the Vibration API. iOS Safari has no Vibration API, but since
 * iOS 18 toggling a native switch (<input type="checkbox" switch>) plays a light system tick,
 * so iOS gets single taps only, and only reliably inside a tap handler.
 */
let enabled = true;

const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const isIOS =
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** True if this phone can give haptic feedback at all; the setting is hidden otherwise. */
export const hapticsSupported = canVibrate || isIOS;

export function setHaptics(on: boolean) {
  enabled = on;
}

function active(): boolean {
  if (!enabled || !hapticsSupported) return false;
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function iosTick() {
  const label = document.createElement('label');
  label.ariaHidden = 'true';
  label.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  label.appendChild(input);
  document.head.appendChild(label);
  label.click();
  label.remove();
}

function buzz(pattern: number | number[], ios: boolean) {
  if (!active()) return;
  try {
    if (canVibrate) navigator.vibrate(pattern);
    else if (isIOS && ios) iosTick();
  } catch {
    /* never let feedback break the game */
  }
}

export const haptics = {
  /** Picking an answer or a coin. */
  tap: () => buzz(12, true),
  /** Locking in a bet. */
  lock: () => buzz([18, 50, 28], true),
  /** Result of the round (Android only: not inside a tap on iOS in group games). */
  right: () => buzz([25, 60, 25, 60, 40], false),
  wrong: () => buzz(120, false),
};
