<script setup>
import { ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { currentUser, isInsider, initials, signOut, TYPE_TH } from '../lib/app.js';
import { cloud } from '../lib/cloud.js';
import MemberEditDialog from './MemberEditDialog.vue';

defineProps({ showAuth: Boolean });
const open = ref(false);
const route = useRoute();
const router = useRouter();
watch(() => route.fullPath, () => { open.value = false; });
function logout() { signOut(); router.push('/'); }
const edit = ref(null);
const home = hash => ({ path: '/', hash });
const links = [[home('#center'), 'Fitness Center'], [home('#news'), 'News & Events'], [home('#today'), 'Calendar'], [home('#pricing'), 'Pricing'], [home('#contact'), 'Contact']];
</script>

<template>
  <header>
    <div class="wrap nav">
      <RouterLink class="logo" to="/">
        <img src="/img/rsu-logo-sm.png" alt="Rangsit University" class="logo-img" width="56" height="56">
        <span>Fitness Center<small>ศูนย์ฟิตเนส มหาวิทยาลัยรังสิต</small></span>
      </RouterLink>
      <nav id="menu" class="menu" :class="{ open }" aria-label="Main">
        <RouterLink v-for="[to, label] in links" :key="label" :to="to" @click="open = false">{{ label }}</RouterLink>
        <!-- with a mouse these live in the profile hover card; touch screens have no hover, so they stay in the menu -->
        <RouterLink v-if="currentUser" class="menu-acct" to="/dashboard" @click="open = false">Dashboard</RouterLink>
        <RouterLink v-if="cloud.staff" class="menu-acct" to="/counter" @click="open = false">Staff</RouterLink>
      </nav>
      <div v-if="showAuth" class="auth">
        <!-- hover card: shows on hover or keyboard focus; on touch screens the pill just opens the dashboard -->
        <div v-if="currentUser" class="acct-hover" @keydown.esc="$event.target.blur()">
          <RouterLink class="acct-pill" :class="{ out: !isInsider(currentUser) }" to="/dashboard" :aria-label="`แดชบอร์ดของ ${currentUser.name}`">
            <i>{{ initials(currentUser.name) }}</i><span>{{ currentUser.name.split(' ')[0] }}</span>
          </RouterLink>
          <div class="acct-card">
            <div>
              <div><span class="eyebrow">Profile · โปรไฟล์</span><h2>{{ currentUser.name }}</h2></div>
              <dl class="kv">
                <dt>ประเภท</dt><dd>{{ TYPE_TH[currentUser.type] }}</dd>
                <template v-if="isInsider(currentUser)"><dt>{{ currentUser.type === 'rsu_student' ? 'รหัสนักศึกษา' : 'รหัสบุคลากร' }}</dt><dd>{{ currentUser.rsuId || '—' }}</dd></template>
                <dt>อีเมล</dt><dd>{{ currentUser.email }}</dd>
                <dt>โทรศัพท์</dt><dd>{{ currentUser.phone || '—' }}</dd>
              </dl>
              <RouterLink class="btn btn-pink btn-block btn-sm" to="/dashboard">ไปที่แดชบอร์ด</RouterLink>
              <button class="btn btn-line btn-block btn-sm" type="button" @click="edit.open(currentUser)">แก้ไขโปรไฟล์</button>
              <RouterLink v-if="cloud.staff" class="btn btn-line btn-block btn-sm" to="/counter">หน้าเจ้าหน้าที่</RouterLink>
              <button class="btn btn-ghost btn-block btn-sm" type="button" @click="logout">ออกจากระบบ</button>
            </div>
          </div>
        </div>
        <RouterLink v-else class="btn btn-pink btn-sm" to="/login">เข้าสู่ระบบ</RouterLink>
      </div>
      <button id="burger" class="burger" type="button" :aria-expanded="open" aria-controls="menu" @click="open = !open">{{ open ? 'Close' : 'Menu' }}</button>
    </div>
    <MemberEditDialog v-if="currentUser" ref="edit" />
  </header>
</template>
