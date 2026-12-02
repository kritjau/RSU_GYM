<script setup>
import { computed, watch, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import { site } from '../lib/content.js';

// Every equipment zone with its full list. /equipment#z-<id> jumps to one zone (from an equipment card on the home page).
const route = useRoute();
const zones = computed(() => [...(site.zones ?? [])].sort((a, b) => a.order - b.order));
const items = z => (z.items || '').split('\n').map(s => s.trim()).filter(Boolean);
// the zones load after navigation, so the router can't scroll to the hash by itself
watch(() => site.zones, async z => {
  if (!z || !/^#z-[\w-]+$/.test(route.hash)) return;
  await nextTick(); document.querySelector(route.hash)?.scrollIntoView();
}, { immediate: true });
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Fitness Center</span>
        <h1>Equipment <em>list.</em></h1>
        <p class="lead">อุปกรณ์ในแต่ละโซนของศูนย์ฟิตเนส</p>
      </div>
    </section>

    <section class="band">
      <div class="wrap" style="display:grid;gap:1.5rem">
        <div v-if="site.error" class="notice warn" role="alert">{{ site.error }}</div>
        <p v-if="site.zones === null" class="empty" role="status">กำลังโหลด…</p>
        <section v-for="z in zones" :id="`z-${z.id}`" :key="z.id" class="panel zone" :class="{ 'has-photo': z.photo }" style="scroll-margin-top:6rem">
          <img v-if="z.photo" class="ph" :src="z.photo" :alt="z.title" loading="lazy" style="filter:none">
          <div class="zone-text">
            <h2>{{ z.title }}</h2>
            <p v-if="z.summary">{{ z.summary }}</p>
            <ul v-if="items(z).length" style="margin:0;padding-left:1.125rem;display:grid;gap:0.375rem"><li v-for="(it, i) in items(z)" :key="i">{{ it }}</li></ul>
          </div>
        </section>
        <p v-if="site.zones && !zones.length" class="empty">ยังไม่มีรายการอุปกรณ์</p>
      </div>
    </section>
  </main>
</template>
