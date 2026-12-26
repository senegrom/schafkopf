<script lang="ts">
  // Words that may go on to the next line between two of them, but not inside a name such as Gras-Sau; one of three parts, such as
  // Schellen-Solo-Tout, may before its last.
  let { words }: { words: string } = $props();
  const parts = (word: string) => (word.split('-').length > 2 ? word.split(/-(?=[^-]*$)/).map((part, last) => (last ? part : `${part}-`)) : [word]);
</script>

{#each words.split(' ') as word, index (index)}{#if index}{' '}{/if}{#each parts(word) as part, at (at)}{#if at}<wbr />{/if}<span>{part}</span>{/each}{/each}

<style>
  span { white-space: nowrap; }
</style>
