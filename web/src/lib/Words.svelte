<script lang="ts">
  // Words that may go on to the next line between two of them, and never inside a name such as Gras-Sau.
  let { words }: { words: string } = $props();
</script>

{#each words.split(' ') as word, index (index)}{#if index}{' '}{/if}<span>{word}</span>{/each}

<style>
  span { white-space: nowrap; }
</style>
