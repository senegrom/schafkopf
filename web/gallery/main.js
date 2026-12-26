import { mount } from 'svelte';
import Gallery from './Gallery.svelte';
import '../src/app.css';

export default mount(Gallery, { target: document.getElementById('app') });
