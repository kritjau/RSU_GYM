<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { site, enDate, upcomingEvents, latestNews } from '../lib/content.js';
import { bkkNow } from '../lib/app.js';

// /news lists news and upcoming events; /news/:id shows one of them.
const route = useRoute();
const today = bkkNow().date;
const loading = computed(() => site.posts === null);
const post = computed(() => route.params.id ? site.posts?.find(p => p.id === route.params.id) ?? null : null);
const news = computed(latestNews);
const events = computed(() => upcomingEvents(today));
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">News &amp; Events</span>
        <h1 v-if="post">{{ post.title }}</h1>
        <h1 v-else>Latest <em>news.</em></h1>
        <p v-if="post" class="lead">{{ post.kind === 'event' ? `${enDate(post.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}${post.time ? ' · ' + post.time : ''}` : enDate(post.date) }}</p>
        <p v-else class="lead">ประกาศ วันปิดทำการ และกิจกรรมของศูนย์ฟิตเนส</p>
      </div>
    </section>

    <section class="band">
      <div class="wrap" style="display:grid;gap:2rem">
        <div v-if="site.error" class="notice warn" role="alert">{{ site.error }}</div>
        <p v-if="loading" class="empty" role="status">กำลังโหลด…</p>

        <template v-else-if="route.params.id">
          <article v-if="post" style="display:grid;gap:1.25rem;max-width:44rem">
            <img v-if="post.photo" class="ph" :src="post.photo" :alt="post.title" style="filter:none">
            <span class="chip">{{ post.kind === 'event' ? 'Event' : post.tag || 'News' }}</span>
            <p v-if="post.body" style="white-space:pre-line">{{ post.body }}</p>
            <p v-else class="empty">ยังไม่มีรายละเอียดเพิ่มเติม สอบถามได้ที่เคาน์เตอร์ศูนย์ฟิตเนส</p>
          </article>
          <p v-else class="empty">ไม่พบข่าวนี้ อาจถูกลบไปแล้ว</p>
          <RouterLink class="link" style="justify-self:start" to="/news">← ข่าวทั้งหมด</RouterLink>
        </template>

        <template v-else>
          <div>
            <div class="head"><div><span class="eyebrow">Coming up</span><h2>Events</h2></div><RouterLink class="link" to="/calendar">View calendar</RouterLink></div>
            <div class="events">
              <RouterLink v-for="e in events" :key="e.id" class="event" :to="`/news/${e.id}`"><div class="date"><b>{{ e.date.slice(8) }}</b><span>{{ enDate(e.date, { month: 'short' }) }}</span></div><div><h3>{{ e.title }}</h3><p class="meta">{{ e.time }}</p></div><span class="link">Details</span></RouterLink>
              <p v-if="!events.length" class="empty">ยังไม่มีกิจกรรมที่จะถึง</p>
            </div>
          </div>
          <div>
            <div class="head"><div><span class="eyebrow">News</span><h2>All news</h2></div></div>
            <div class="news">
              <RouterLink v-for="n in news" :key="n.id" class="card" :to="`/news/${n.id}`"><img v-if="n.photo" class="ph" :src="n.photo" alt="" loading="lazy"><div v-else class="ph" data-label="Photo"></div><span class="chip">{{ n.tag || 'News' }}</span><h3>{{ n.title }}</h3><p class="meta">{{ enDate(n.date) }}</p></RouterLink>
            </div>
            <p v-if="!news.length" class="empty">ยังไม่มีข่าว</p>
          </div>
        </template>
      </div>
    </section>
  </main>
</template>
