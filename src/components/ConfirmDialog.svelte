<script lang="ts">
  import { confirmRequest } from '../lib/dialog';

  let dialog = $state<HTMLDialogElement>();
  const req = $derived($confirmRequest);

  $effect(() => {
    if (!dialog) return;
    if (req && !dialog.open) dialog.showModal();
    else if (!req && dialog.open) dialog.close();
  });

  function finish(ok: boolean) {
    const r = $confirmRequest;
    confirmRequest.set(null);
    r?.resolve(ok);
  }
</script>

<!-- Native <dialog>: focus stays inside, Escape cancels, and it sits above everything else. -->
<dialog
  bind:this={dialog}
  aria-labelledby="confirm-title"
  aria-describedby={req?.body ? 'confirm-body' : undefined}
  oncancel={(e) => {
    e.preventDefault();
    finish(false);
  }}
  onclick={(e) => {
    // A tap on the backdrop (outside the box) cancels.
    if (e.target === dialog) finish(false);
  }}
>
  {#if req}
    <div class="box">
      <h2 id="confirm-title">{req.title}</h2>
      {#if req.body}<p id="confirm-body" class="muted">{req.body}</p>{/if}
      <div class="buttons">
        <button class="btn btn-secondary" onclick={() => finish(false)}>{req.cancel}</button>
        <button class="btn {req.danger ? 'btn-danger' : 'btn-primary'}" onclick={() => finish(true)}>{req.confirm}</button>
      </div>
    </div>
  {/if}
</dialog>

<style>
  dialog {
    border: none;
    padding: 0;
    background: transparent;
    color: var(--text);
    width: min(420px, calc(100vw - 32px));
    max-width: none;
  }
  dialog::backdrop {
    background: rgba(0, 0, 0, 0.65);
    backdrop-filter: blur(2px);
  }
  dialog[open] .box {
    animation: pop 0.22s cubic-bezier(0.2, 1.4, 0.4, 1);
  }
  @keyframes pop {
    from {
      transform: scale(0.9);
      opacity: 0;
    }
  }
  .box {
    background: linear-gradient(180deg, var(--felt-2), var(--felt-3));
    border: 2px solid var(--gold);
    border-radius: 20px;
    padding: 22px 20px 18px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
  }
  h2 {
    font-size: 1.35rem;
  }
  p {
    margin: 0 0 18px;
  }
  .buttons {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 8px;
  }
  .btn-danger {
    background: linear-gradient(180deg, #e25555, #b91c1c);
    color: #fff;
    box-shadow: 0 4px 0 #6e1010;
  }
</style>
