import { createApp } from 'vue';
import App from './App.vue';
import router from './router.js';
import './assets/site.css';
import { startCloud } from './lib/cloud.js';

startCloud();   // no-op in the demo; with Firebase, restores the Google session and loads member data

createApp(App).use(router).mount('#app');
