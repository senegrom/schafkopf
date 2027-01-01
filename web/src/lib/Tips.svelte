<script lang="ts" generics="Choice extends string">
  import { untrack } from 'svelte';
  import { FILES } from '../../network/files.js';
  import type { NetworkStatus } from './types';
  import Button from './Button.svelte';
  import { KI, TIPS } from './words.de.js';

  // Whether, or when, the KI gives a tip: the choices there are and the one that is chosen. Below them stands what tips cost, as long as there are none and nothing else has loaded the same
  // already (`isPaid`); and once they are chosen how it is with the KI, `ki`, until that is there. The line keeps its place while it is empty.
  let { choices, chosen, isOn, isPaid = false, ki, onchoose }: { choices: Record<Choice, string>; chosen: Choice; isOn: boolean; isPaid?: boolean; ki: NetworkStatus; onchoose: (choice: Choice) => void } = $props();

  const failed = ({ isGivenUp }: NetworkStatus) => (isGivenUp ? KI.givenUp() : KI.failed());
  let stands = $derived(!isOn ? (isPaid ? '' : KI.costs(FILES.large.bytes)) : ki.state === 'loading' ? KI.loading(ki.part) : ki.state === 'failed' ? failed(ki) : '');

  // Only what comes of it is heard, and not every percent on the way.
  let told = $state(''), before = untrack(() => ki.state);
  $effect.pre(() => {
    const { state } = ki;
    if (state !== before) told = state === 'ready' ? KI.ready() : state === 'failed' ? failed(ki) : '';
    before = state;
  });
</script>

<div role="group" aria-labelledby="tips">
  <p id="tips">{TIPS}</p>
  <div class="when" class:four={Object.keys(choices).length > 3}>
    {#each Object.keys(choices) as Choice[] as choice (choice)}<Button words={choices[choice]} pressed={chosen === choice} onpress={() => onchoose(choice)} />{/each}
  </div>
  <p class="stands">{stands}</p>
  <p class="visually-hidden" role="status">{told}</p>
</div>

<style>
  p { margin-bottom: 6px; }
  .when { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; margin-bottom: 4px; }
  /* Four of them have room only with their words a little closer, two of them in two lines; and these grow with the sheet, which on a phone on its side is much narrower than the window. */
  .four { --button-inner: 2px; --size-button: min(.9375rem, 5.1cqw); container-type: inline-size; }
  .stands { min-height: 1.35em; margin: 0; font-size: .9375em; line-height: 1.35; }
</style>
