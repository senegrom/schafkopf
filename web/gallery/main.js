import { mount } from 'svelte';
import { setOf } from '../src/cards/sets.js';
import { loadSet } from '../src/lib/card-pictures.js';
import Gallery from './Gallery.svelte';
import '../src/app.css';

// With the pictures of the set there from the start, none is photographed without them.
await loadSet(setOf(new URLSearchParams(location.search).get('cards')));

export default mount(Gallery, { target: document.getElementById('app') });
