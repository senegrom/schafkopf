<script lang="ts">
  // Something that is either on or off, with a line under it that says what it brings, where one is needed.
  let { words, small = '', checked, disabled = false, onchange }: { words: string; small?: string; checked: boolean; disabled?: boolean; onchange: (on: boolean) => void } = $props();
</script>

<label class:faint={disabled}><input type="checkbox" {checked} {disabled} onchange={event => onchange(event.currentTarget.checked)} /><span>{words}{#if small}{' '}<small>{small}</small>{/if}</span></label>

<style>
  label { --tick: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none' stroke='%231d1a16' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 10.5 8 15 16.5 5'/%3E%3C/svg%3E");
    display: flex; align-items: center; gap: 12px; min-height: 48px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  input { flex: none; appearance: none; width: 28px; height: 28px; margin: 0; border: 2px solid var(--words); border-radius: 7px; background: none center / 20px no-repeat; cursor: inherit; }
  input:checked { border-color: var(--gold-words); background-color: var(--gold-words); background-image: var(--tick); }
  small { display: block; font-size: .875em; line-height: 1.2; }
  .faint { color: var(--faint); cursor: default; }
  .faint input { border-color: var(--edge); }
  .faint input:checked { background-color: var(--edge); }
</style>
