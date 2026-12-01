import { createApp } from 'vue';
import App from './App.vue';
import router from './router.js';
import './assets/site.css';
import { startCloud } from './lib/cloud.js';
import { startContent } from './lib/content.js';

startCloud();   // no-op in the demo; with Firebase, restores the Google session and loads member data
startContent(); // prices, social links, news, events and equipment (public, no sign-in needed)

createApp(App).use(router).mount('#app');
