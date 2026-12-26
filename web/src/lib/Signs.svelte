<!-- The shapes of the drawn cards, once for the whole page: four signs in a field of 100 by 100, told apart by outline and inside and not only
     by colour, and eight ranks as strokes, 66 high, in the colour of the words around them. Each has its own strokes, because <use> takes none
     from here. -->
<svg class="shapes" aria-hidden="true">
  <symbol id="sign-0" viewBox="0 0 100 100">
    <path fill="#6b3f16" d="M50 99C28 91 12 72 12 46H88C88 72 72 91 50 99Z" />
    <path fill="#cb8d3c" d="M50 91C33 84 19 69 19 46H81C81 69 67 84 50 91Z" />
    <path fill="#e2ad62" d="M27 54C28 65 34 75 42 81C36 71 34 63 34 54Z" />
    <path fill="#6b3f16" d="M8 48C8 26 26 16 50 16C74 16 92 26 92 48C92 54 86 56 80 56H20C14 56 8 54 8 48Z" />
    <path fill="none" stroke="#8d5a28" stroke-width="3.5" stroke-linecap="round" d="M19 42C27 34 35 34 43 42M57 42C65 34 73 34 81 42M38 28C46 21 54 21 62 28" />
    <path fill="none" stroke="#6b3f16" stroke-width="9" stroke-linecap="round" d="M50 18V6" />
  </symbol>
  <symbol id="sign-1" viewBox="0 0 100 100">
    <path fill="#1f7a3d" d="M50 2C66 26 94 38 94 60C94 76 80 84 66 80C60 78 56 74 54 70L58 98H42L46 70C44 74 40 78 34 80C20 84 6 76 6 60C6 38 34 26 50 2Z" />
    <path fill="#2f9350" d="M46 18C36 36 14 44 13 60C13 68 19 74 27 74C38 74 46 66 46 56Z" />
    <path fill="none" stroke="#fbf6e8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" d="M50 27V70M29 46L50 62L71 46" />
  </symbol>
  <symbol id="sign-2" viewBox="0 0 100 100">
    <path fill="#c8201c" d="M50 95C22 70 5 52 5 31C5 15 17 6 29 6C39 6 47 12 50 22C53 12 61 6 71 6C83 6 95 15 95 31C95 52 78 70 50 95Z" />
    <path fill="none" stroke="#e8635a" stroke-width="6" stroke-linecap="round" d="M15 33C15 23 21 16 30 15" />
  </symbol>
  <symbol id="sign-3" viewBox="0 0 100 100">
    <path fill="none" stroke="#1d1a16" stroke-width="8" stroke-linecap="round" d="M50 14V6" />
    <circle fill="#1d1a16" cx="50" cy="56" r="42" />
    <circle fill="#f0b81c" cx="50" cy="56" r="35" />
    <path fill="none" stroke="#fbe08a" stroke-width="5" stroke-linecap="round" d="M24 42C28 33 34 28 42 26" />
    <path fill="none" stroke="#1d1a16" stroke-width="7" d="M14 50H86" />
    <path fill="none" stroke="#1d1a16" stroke-width="8" d="M50 66V88" />
    <circle fill="#1d1a16" cx="50" cy="66" r="8" />
  </symbol>
  {#each RANKS as rank, index (index)}
    <symbol id="rank-{index}" viewBox="-6 -6 {rank.wide} 66"><path fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" d={rank.path} /></symbol>
  {/each}
</svg>

<script module>
  /** The ranks from the Sieben to the Sau, as strokes: how wide each is, and its line. */
  export const RANKS = [
    { wide: 48, path: 'M0 0H36L13 54' },
    { wide: 46, path: 'M17 25C36 25 36 0 17 0C-2 0 -2 25 17 25C40 25 40 54 17 54C-6 54 -6 25 17 25Z' },
    { wide: 48, path: 'M35 17C35 40 -5 40 1 14C6 -5 35 -5 35 17C35 38 27 50 10 54' },
    { wide: 50, path: 'M0 0V33C0 61 38 61 38 33V0' },
    { wide: 54, path: 'M21 0C49 0 49 54 21 54C-7 54 -7 0 21 0Z' },
    { wide: 48, path: 'M0 0V54M34 0L2 32M13 22L36 54' },
    { wide: 71, path: 'M0 11L14 0V54M43 0C64 0 64 54 43 54C22 54 22 0 43 0Z' },
    { wide: 54, path: 'M0 54L21 0L42 54M8 36H34' },
  ];
</script>

<style>
  .shapes { position: absolute; width: 0; height: 0; }
</style>
