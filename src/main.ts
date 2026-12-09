import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import App from './App.svelte';
import './app.css';
import { updateReady } from './lib/app';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const update = registerSW({
    onNeedRefresh() {
      // Offered on the home screen only; the app never reloads during a game.
      updateReady.set(() => void update(true));
    },
  });
}

mount(App, { target: document.getElementById('app')! });
