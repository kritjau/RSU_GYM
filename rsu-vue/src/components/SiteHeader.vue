<script setup>
import { ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { currentUser, isInsider, initials, signOut, TYPE_TH } from '../lib/app.js';
import { cloud } from '../lib/cloud.js';

defineProps({ showAuth: Boolean });
const open = ref(false);
const route = useRoute();
const router = useRouter();
const profile = ref(null);
watch(() => route.fullPath, () => { open.value = false; profile.value?.close(); });
function logout() { profile.value.close(); signOut(); router.push('/'); }
const home = hash => ({ path: '/', hash });
const links = [[home('#center'), 'Fitness Center'], [home('#news'), 'News & Events'], ['/calendar', 'Calendar'], [home('#pricing'), 'Pricing'], [home('#contact'), 'Contact']];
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
        <RouterLink v-if="currentUser" to="/dashboard" @click="open = false">Dashboard</RouterLink>
        <RouterLink v-if="cloud.staff" to="/counter" @click="open = false">Staff</RouterLink>
      </nav>
      <div v-if="showAuth" class="auth">
        <button v-if="currentUser" class="acct-pill" :class="{ out: !isInsider(currentUser) }" type="button" aria-haspopup="dialog" :aria-label="`โปรไฟล์ของ ${currentUser.name}`" @click="profile.showModal()">
          <i>{{ initials(currentUser.name) }}</i><span>{{ currentUser.name.split(' ')[0] }}</span>
        </button>
        <RouterLink v-else class="btn btn-pink btn-sm" to="/login">เข้าสู่ระบบ</RouterLink>
      </div>
      <button id="burger" class="burger" type="button" :aria-expanded="open" aria-controls="menu" @click="open = !open">{{ open ? 'Close' : 'Menu' }}</button>
    </div>
    <dialog v-if="currentUser" ref="profile" aria-labelledby="pf-title" style="border-top:0.375rem solid var(--pink)">
      <div class="dlg">
        <div><span class="eyebrow">Profile · โปรไฟล์</span><h2 id="pf-title">{{ currentUser.name }}</h2></div>
        <dl class="kv">
          <dt>ประเภท</dt><dd>{{ TYPE_TH[currentUser.type] }}</dd>
          <template v-if="isInsider(currentUser)"><dt>{{ currentUser.type === 'rsu_student' ? 'รหัสนักศึกษา' : 'รหัสบุคลากร' }}</dt><dd>{{ currentUser.rsuId || '—' }}</dd></template>
          <dt>อีเมล</dt><dd>{{ currentUser.email }}</dd>
          <dt>โทรศัพท์</dt><dd>{{ currentUser.phone || '—' }}</dd>
        </dl>
        <RouterLink class="btn btn-pink btn-block" to="/dashboard" @click="profile.close()">ไปที่แดชบอร์ด</RouterLink>
        <button class="btn btn-ghost btn-block" type="button" @click="logout">ออกจากระบบ</button>
        <button class="btn btn-ghost btn-block" type="button" @click="profile.close()">ปิด</button>
      </div>
    </dialog>
  </header>
</template>
