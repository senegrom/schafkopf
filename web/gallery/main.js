import { mount } from 'svelte';
import { loadSets } from '../src/lib/card-pictures.js';
import Gallery from './Gallery.svelte';
import '../src/app.css';

// With the pictures of all sets there from the start, none is photographed without them.
await loadSets();

export default mount(Gallery, { target: document.getElementById('app') });
