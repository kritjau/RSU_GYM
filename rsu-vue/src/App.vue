<script setup>
import { RouterView, useRoute } from 'vue-router';
import SiteHeader from './components/SiteHeader.vue';
import SiteFooter from './components/SiteFooter.vue';
import { toastMsg, toastShow } from './lib/app.js';
const route = useRoute();
</script>

<template>
  <div v-if="route.meta.demo" class="demo-bar">{{ route.meta.demo }}</div>
  <SiteHeader :show-auth="!route.meta.noAuth" />
  <RouterView />
  <SiteFooter :full="!!route.meta.fullFooter" />
  <div class="toast" :class="{ show: toastShow }" role="status">{{ toastMsg }}</div>
</template>
