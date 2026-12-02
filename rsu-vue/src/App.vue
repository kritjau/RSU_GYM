<script setup>
import { RouterView, useRoute } from 'vue-router';
import SiteHeader from './components/SiteHeader.vue';
import SiteFooter from './components/SiteFooter.vue';
import { useRouter } from 'vue-router';
import { toastMsg, toastShow, viewingAs, setViewAs, VIEW_AS } from './lib/app.js';
const route = useRoute(), router = useRouter();
function backToMe() { setViewAs(null); router.push('/dashboard'); }
</script>

<template>
  <div v-if="route.meta.demo" class="demo-bar">{{ route.meta.demo }}</div>
  <div v-if="viewingAs" class="demo-bar" role="status">กำลังดูเว็บในฐานะ {{ VIEW_AS[viewingAs] }} · <button type="button" @click="backToMe">กลับเป็นบัญชีจริง</button></div>
  <SiteHeader :show-auth="!route.meta.noAuth" />
  <RouterView />
  <SiteFooter :full="!!route.meta.fullFooter" />
  <div class="toast" :class="{ show: toastShow }" role="status">{{ toastMsg }}</div>
</template>
