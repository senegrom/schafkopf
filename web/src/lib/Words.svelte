<script lang="ts">
  // Words that may go on to the next line between two of them, but not inside a name such as Gras-Sau; one of three parts, such as
  // Schellen-Solo-Tout, may after its first, as the first two together are too wide for a bubble on the narrowest phones.
  let { words }: { words: string } = $props();
  const parts = (word: string) => {
    const [first, ...others] = word.split('-');
    return others.length > 1 ? [`${first}-`, others.join('-')] : [word];
  };
</script>

{#each words.split(' ') as word, index (index)}{#if index}{' '}{/if}{#each parts(word) as part, at (at)}{#if at}<wbr />{/if}<span>{part}</span>{/each}{/each}

<style>
  span { white-space: nowrap; }
</style>
