import { writable } from 'svelte/store';

export interface ConfirmRequest {
  title: string;
  body?: string;
  confirm: string;
  cancel: string;
  /** Styles the confirm button as a destructive action. */
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

/** The open confirmation, rendered by ConfirmDialog in App. */
export const confirmRequest = writable<ConfirmRequest | null>(null);

/** An in-app replacement for window.confirm(). Resolves true if the user confirms. */
export function ask(opts: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    confirmRequest.update((prev) => {
      prev?.resolve(false);
      return { ...opts, resolve };
    });
  });
}
