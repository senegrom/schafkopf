import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';

// Where the game could not be drawn, index.html has said so.
const isStopped = document.getElementById('boot').hasAttribute('data-stopped');

export default isStopped ? null : mount(App, { target: document.getElementById('app') });
