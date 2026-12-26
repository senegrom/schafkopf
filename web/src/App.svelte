<script>
  import { onMount } from 'svelte';
  import { startOffline, takeUpdate, watchOffline } from './lib/offline.js';
  import { PAGE } from './lib/words.de.js';

  let waits = $state(false), refused = $state(false);
  onMount(() => {
    startOffline();
    return watchOffline(now => { waits = now.waits; });
  });
  async function update() { refused = !await takeUpdate(() => location.reload()); }
</script>

<h1>{PAGE.name}</h1>
{#if waits}<button data-update onclick={update}>{PAGE.update}</button>{/if}
<p role="status">{refused ? PAGE.otherWindows : ''}</p>
