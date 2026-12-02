<script setup>
import { RouterLink } from 'vue-router';
import { computed } from 'vue';
import { HOURS } from '../lib/app.js';
import { site, SOCIAL } from '../lib/content.js';
import { firebaseEnabled } from '../lib/firebase.js';
import { cloud } from '../lib/cloud.js';
defineProps({ full: Boolean });
const social = computed(() => SOCIAL.filter(([k]) => site.social[k]));   // admins set these on /admin
</script>

<template>
  <footer>
    <div class="wrap">
      <template v-if="full">
        <div class="foot">
          <div>
            <RouterLink class="logo" to="/">
              <img src="/img/rsu-logo-sm.png" alt="Rangsit University" class="logo-img" width="56" height="56">
              <span>Fitness Center<small>ศูนย์ฟิตเนส มหาวิทยาลัยรังสิต</small></span>
            </RouterLink>
          </div>
          <div><h4>Hours</h4><div class="hours"><span>จ.–ศ.</span><span>{{ HOURS }}</span><span>ส.–อา.</span><span>ปิด</span><span>วันหยุด</span><span>ปิด</span></div></div>
          <div><h4>Menu</h4><ul><li><a href="#center">Equipment</a></li><li><a href="#news">News &amp; Events</a></li><li><RouterLink to="/calendar">Calendar</RouterLink></li><li><a href="#pricing">Pricing</a></li><li><a href="#contact">Contact</a></li></ul></div>
          <div v-if="social.length"><h4>Follow</h4><ul><li v-for="[k, label] in social" :key="k"><a :href="site.social[k]" target="_blank" rel="noopener">{{ label }}</a></li></ul></div>
        </div>
        <div class="copy"><span>© 2026 RSU Fitness Center · Rangsit University</span><span><RouterLink to="/privacy" target="_blank" rel="noopener">นโยบายความเป็นส่วนตัว (PDPA)</RouterLink> · <RouterLink to="/login">เข้าสู่ระบบ</RouterLink><template v-if="!firebaseEnabled || cloud.staff"> · <RouterLink to="/counter">เคาน์เตอร์</RouterLink> · <RouterLink to="/admin">ผู้ดูแลระบบ</RouterLink></template></span></div>
      </template>
      <div v-else class="copy" style="margin-top:0;padding-top:0;border-top:0"><span>© 2026 RSU Fitness Center · Rangsit University</span><span><RouterLink to="/privacy" target="_blank" rel="noopener">นโยบายความเป็นส่วนตัว (PDPA)</RouterLink></span></div>
    </div>
  </footer>
</template>
