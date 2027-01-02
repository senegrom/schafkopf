<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { EarlierPicture, OnEarlier } from './types';
  import Button from './Button.svelte';
  import Flag from './Flag.svelte';
  import Sheet from './Sheet.svelte';
  import Words from './Words.svelte';
  import { cameTooSoon, onePress } from './press.js';
  import { ALL_DEALS, BROUGHT, DONE, EARLIER, GIVEN, RECOUNT, THROWN_APART, TIP } from './words.de.js';

  // The deals that are over, the newest first: who has played what, what it has brought you, and what your cards have given away. A press on one opens the look back at it, which then lies over all this
  // (`covered`), and whoever closes that finds the list where it was. Over the rows stands how one gets on, or how far the KI has come that goes through them; at the foot the button for that, which
  // stops it as well. `top` and `at`: so far the list was scrolled, and at this row, before it was drawn anew.
  let { earlier, top = 0, at = '', covered = false, on, onclose }: { earlier: EarlierPicture; top?: number; at?: string; covered?: boolean; on: OnEarlier; onclose: () => void } = $props();

  // What comes here under a finger takes no press that was meant for what stood there before. What costs a download waits longer, as in the look back.
  const RESTING = 1600;
  let since = 0;
  $effect.pre(() => { void covered; since = performance.now(); });
  const look = ({ key, kept }: EarlierPicture['rows'][number]) => onePress((event: MouseEvent) => { if (cameTooSoon(event, since)) return; last = key; on.look(kept, key); });
  const recount = (event: MouseEvent) => { const { press, isOn } = earlier; if (!press.faint && !cameTooSoon(event, since) && (!press.small || event.timeStamp - since >= RESTING)) on.recount(!isOn); };

  // The button keeps the room for all that it may say while the sheet is open, so that the foot stays as high as it is.
  const room = untrack(() => ({ words: RECOUNT, small: earlier.loads }));

  // For the Tab key the rows are one stop, and the arrows lead from one to the next.
  let list: HTMLElement, last = $state.raw(untrack(() => at)), stop = $derived((earlier.rows.find(({ key, opens }) => opens && key === last) ?? earlier.rows.find(({ opens }) => opens))?.key);
  function key(event: KeyboardEvent) {
    const all = [...list.querySelectorAll('button')], at = all.indexOf(event.target as HTMLButtonElement), to = ({ ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: all.length - 1 } as Record<string, number>)[event.key];
    if (to === undefined || at < 0 || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    all[to]?.focus();
  }

  // Whoever comes back from a deal is at its row again. The browser has lost that place with the sheet that is gone.
  let wasCovered = untrack(() => covered);
  $effect(() => {
    if (wasCovered && !covered) (list.querySelector<HTMLElement>('button[tabindex="0"]') ?? list.closest('dialog'))?.focus({ preventScroll: true });
    wasCovered = covered;
  });

  // In a low window the whole sheet scrolls, and not the list in it.
  onMount(() => {
    const parts = [list, list.closest('.content')!], scrolled = () => on.scrolled(Math.max(...parts.map(part => part.scrollTop)));
    for (const part of parts) { part.scrollTop = top; part.addEventListener('scroll', scrolled, { passive: true }); }
  });

  // That it has begun and that it is done is heard, and not every deal on the way.
  let told = $state(''), before = untrack(() => earlier.isOn);
  $effect.pre(() => {
    const { isOn, isLost, line, done } = earlier;
    if (isOn !== before) told = isOn || isLost ? line : done;
    before = isOn;
  });
</script>

<Sheet title={EARLIER} tall lists {onclose}>
  <h2>{EARLIER}</h2>
  <p class="visually-hidden" role="status">{told}</p>
  {#if earlier.line}<p class="line" data-room={earlier.room}><span>{earlier.line}</span></p>{/if}
  {#if earlier.yours}
    <p class="yours">{earlier.yours}</p>
    <div class="which"><Button words={ALL_DEALS} pressed={!earlier.only} onpress={() => on.only(false)} /><Button words={GIVEN} pressed={earlier.only} onpress={() => on.only(true)} /></div>
  {/if}
  {#if earlier.none}<p class="none">{earlier.none}</p>{:else}<p class="heads row" aria-hidden="true"><span></span><span></span><span>{BROUGHT}</span><span>{GIVEN}</span></p>{/if}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <ul class="list" bind:this={list} style:--digits={Math.max(0, ...earlier.rows.map(({ number }) => number.length))} onkeydown={key}>
    {#each earlier.rows as one (one.key)}
      {@const { key, opens, number, played, says, tipped, paid, cost, spoken } = one}
      {#snippet row()}
        <span class="visually-hidden">{spoken}</span>
        <span class="row" aria-hidden="true">
          <span class="number">{number}</span>
          <span class="played">{#if played === THROWN_APART}{played}{:else}<Words words={played} />{/if}{#if tipped}{' '}<i><Flag flag={{ kind: 'tip', words: TIP, spoken: '' }} /></i>{/if}{#if says}<small>{says}</small>{/if}</span>
          <span>{paid}</span><strong>{cost}</strong>
        </span>
      {/snippet}
      <li>{#if opens}<button tabindex={key === stop ? 0 : -1} aria-haspopup="dialog" onfocus={() => { last = key; }} onclick={look(one)}>{@render row()}</button>{:else}{@render row()}{/if}</li>
    {/each}
  </ul>
  {#snippet buttons()}
    <Button {...earlier.press} {room} onpress={recount} />
    <Button words={DONE} onpress={onclose} />
  {/snippet}
</Sheet>

<style>
  h2 { margin-block: 10px 6px; font-size: 1.25em; font-weight: 700; }
  /* It always has room for the longest of its sentences, so that nothing moves as another one comes. */
  .line { display: grid; font-size: min(.9375em, 4.7vw); line-height: 1.35; }
  .line span, .line::after { grid-area: 1 / 1; }
  .line::after { content: attr(data-room); visibility: hidden; }
  .yours { font-size: min(.9375em, 4.7vw); line-height: 1.35; }
  .which { --button-high: 44px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-block: 8px 4px; }
  .none { padding-block: 16px; text-align: center; }

  /* The numbers stand under their words, whatever is played, as all of it grows with the width of the sheet at most, which ends at 560. */
  .row, .list { --size-row: min(1em, 4.6vw, 25px); font-size: var(--size-row); }
  .row { --brought: 3.7em; --given: 4.4em; display: grid; grid-template-columns: calc(var(--digits, 0) * 1ch) minmax(0, 1fr) var(--brought) var(--given); align-items: center; gap: 6px; font-variant-numeric: tabular-nums; text-align: right; }
  .row .row, .list .row { font-size: inherit; }
  .heads { margin-inline: -3px; padding: 0 8px 2px; }
  .heads span { font-size: .8125em; line-height: 1.3; }
  .list { margin-inline: -3px; padding-inline: 4px; }
  li { border-top: 1px solid var(--edge-quiet); }
  li > .row, li button { min-height: 44px; }
  li > .row { padding: 4px; }
  button { display: grid; align-items: center; width: 100%; padding: 4px; border-radius: 8px; }
  button:focus-visible { outline-offset: -3px; }
  .number { color: var(--faint); }
  .played { line-height: 1.2; text-align: left; }
  /* Among words it does not always lie on whole points, and so is a little higher than over a card, or its own would reach beyond it. */
  i { --flag: calc(1.25 * var(--size-flag)); display: inline-block; font-style: normal; vertical-align: -2px; }
  i > :global(.flag) { padding-inline: 4px; }
  small { display: block; margin-top: 2px; color: var(--faint); font-size: .8125em; line-height: 1.25; }
  strong { font-weight: 700; }
  /* Where a bar for scrolling takes its place from the list, it does so from the words over it. */
  @media (min-height: 501px) { .heads { overflow: hidden; } .heads, .list { scrollbar-gutter: stable; } }
  @media (hover: hover) { button:hover { background: var(--button); } }
  /* On its side each of these sentences has room in one line, in an iPhone's wider letters and in large text too, and so there is more of the list in sight. */
  @media (max-height: 500.98px) and (orientation: landscape) {
    .line, .yours { font-size: min(.9375em, 2.15vw); }
    .row, .list { --size-row: min(1em, 2.8vw); }
  }
  @media (max-height: 300px) and (orientation: landscape) { h2 { display: none; } }
</style>
