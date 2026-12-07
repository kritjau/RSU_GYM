<script setup>
import { RouterView, useRoute } from 'vue-router';
import SiteHeader from './components/SiteHeader.vue';
import SiteFooter from './components/SiteFooter.vue';
import StaffHeader from './components/StaffHeader.vue';
import { useRouter } from 'vue-router';
import { cloud } from './lib/cloud.js';
import { toastMsg, toastShow, viewingAs, setViewAs, VIEW_AS } from './lib/app.js';
const route = useRoute(), router = useRouter();
function backToMe() { setViewAs(null); router.push(cloud.staff ? '/staff' : '/dashboard'); }   // staff go home to the staff area
</script>

<template>
  <div v-if="route.meta.demo" class="demo-bar">{{ route.meta.demo }}</div>
  <div v-if="viewingAs" class="demo-bar" role="status">กำลังดูเว็บในฐานะ {{ VIEW_AS[viewingAs] }} · <button type="button" @click="backToMe">กลับเป็นบัญชีจริง</button></div>
  <!-- staff pages get their own header and no public footer, so the two areas never mix -->
  <StaffHeader v-if="route.meta.staff" />
  <SiteHeader v-else :show-auth="!route.meta.noAuth" />
  <RouterView />
  <SiteFooter v-if="!route.meta.staff" :full="!!route.meta.fullFooter" />
  <div class="toast" :class="{ show: toastShow }" role="status">{{ toastMsg }}</div>
</template>
