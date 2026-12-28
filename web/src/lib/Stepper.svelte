<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { stepOf } from './words.de.js';

  // A number between two buttons, for the one below it and the one above. Held down they go on, and each of several quick taps counts. With `ontype` a tap on the number
  // brings the digits of the phone, and it is told after each of them, and whether that goes on with the last one. `open` says which of the two has somewhere to go, less
  // first; `label` stands over all three.
  let { part, label, value, open, ontype = null, onstep }:
    { part: 'points' | 'runs'; label: string; value: number | null; open: [boolean, boolean]; ontype?: ((value: number | null, goesOn: boolean) => void) | null; onstep: (up: boolean) => void } = $props();

  const HELD = 400, EVERY = 70;
  let timer: ReturnType<typeof setTimeout>, hasRun = false;
  const stop = () => clearTimeout(timer);
  onDestroy(stop);
  const hold = (up: boolean) => (event: PointerEvent) => {
    stop();
    hasRun = false;
    if (event.button > 0) return;
    const run = () => {
      if (!open[up ? 1 : 0]) return;
      hasRun = true;
      onstep(up);
      timer = setTimeout(run, EVERY);
    };
    timer = setTimeout(run, HELD);
  };
  // The click that ends a run is no step of its own. One from the keyboard comes without a finger.
  const press = (up: boolean) => (event: MouseEvent) => {
    stop();
    if (!hasRun || !event.detail) onstep(up);
    hasRun = false;
  };

  let goesOn = false;
  const begin = () => { goesOn = false; };
  /** What cannot be told does not stay in the field either: there is again what was told before, and the next digit takes its place, as after a tap on it. */
  async function type({ currentTarget: field }: Event & { currentTarget: HTMLInputElement }) {
    const digits = field.value.replace(/\D/g, ''), typed = digits ? Number(digits) : null;
    ontype?.(typed, goesOn);
    goesOn = true;
    await tick();
    field.value = `${value ?? ''}`;
    if (value !== typed) field.select();
  }
  function key(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (event.key === 'Enter') event.currentTarget.blur();
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    onstep(event.key === 'ArrowUp');
  }
</script>

{#snippet button(up: boolean)}
  <button class:faint={!open[up ? 1 : 0]} aria-disabled={!open[up ? 1 : 0] || undefined} aria-label={stepOf(part, up)} onpointerdown={hold(up)} onpointerup={stop} onpointerleave={stop} onpointercancel={stop} onclick={press(up)}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d={up ? 'M2 8H14M8 2V14' : 'M2 8H14'} /></svg>
  </button>
{/snippet}

<div class="stepper" role="group" aria-labelledby="told-{part}">
  <p id="told-{part}">{label}</p>
  {@render button(false)}
  {#if ontype}
    <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" aria-labelledby="told-{part}" value={value ?? ''} onfocus={begin} oninput={type} onclick={event => { begin(); event.currentTarget.select(); }} onkeydown={key} />
  {:else}<b>{value}</b>{/if}
  {@render button(true)}
</div>

<style>
  .stepper { display: grid; grid-template-columns: minmax(44px, 1fr) minmax(44px, 1.2fr) minmax(44px, 1fr); gap: var(--over) 3px; align-items: center; }
  p { grid-column: 1 / -1; line-height: 1.2; }
  button { display: grid; place-items: center; min-height: var(--button-high); border: 1px solid var(--edge); border-radius: 11px; background: var(--button); box-shadow: 0 1px 2px #0003; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
  .faint { border-color: var(--edge-quiet); color: var(--faint); box-shadow: none; cursor: default; }
  button:active:not(.faint) { filter: brightness(.88); }
  @media (hover: hover) { button:hover:not(.faint) { filter: brightness(1.12); } }
  svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
  /* Larger than the words around it, and so never under 16 on an iPhone, which would enlarge the whole page for a smaller field; and in large text no higher than the buttons. */
  input, b { font: inherit; font-size: min(1.125em, .75 * var(--button-high)); font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; text-align: center; }
  input { appearance: none; width: 100%; min-width: 0; min-height: var(--button-high); margin: 0; padding: 0; border: 1px solid var(--edge); border-radius: 8px; background: var(--felt-deep); color: inherit; }
</style>
