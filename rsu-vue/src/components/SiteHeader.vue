<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { currentUser, isInsider, isProfessor, initials, signOut, TYPE_TH, canViewAs, viewAs, setViewAs, VIEW_AS } from '../lib/app.js';
import { cloud } from '../lib/cloud.js';
import MemberEditDialog from './MemberEditDialog.vue';

defineProps({ showAuth: Boolean });
const open = ref(false);
const route = useRoute();
const router = useRouter();
// profile card: hover previews it (mouse); click or tap keeps it open until you click outside, press Esc or tab away
const card = ref(false), acct = ref(null), pill = ref(null);
const outside = e => { if (card.value && !acct.value?.contains(e.target)) card.value = false; };
onMounted(() => document.addEventListener('pointerdown', outside));
onUnmounted(() => document.removeEventListener('pointerdown', outside));
function closeCard() { card.value = false; pill.value?.focus(); }
watch(() => route.fullPath, () => { open.value = false; card.value = false; });
function logout() { signOut(); router.push('/'); }
function switchView(v) { setViewAs(v); router.push('/dashboard'); }   // /dashboard sends you to the dashboard for that role
const edit = ref(null);
function editProfile() { card.value = false; edit.value.open(currentUser.value); }
const home = hash => ({ path: '/', hash });
// [link, label, page it stands for]: the item lights up while you are on that page, so you can tell where you are
const links = [[home('#center'), 'Equipment', '/equipment'], [home('#news'), 'News & Events', '/news'], [home('#today'), 'Calendar', '/calendar'], [home('#pricing'), 'Pricing'], [home('#contact'), 'Contact']];
const here = page => !!page && route.path.startsWith(page);
</script>

<template>
  <header>
    <div class="wrap nav">
      <RouterLink class="logo" to="/">
        <img src="/img/rsu-logo-sm.png" alt="Rangsit University" class="logo-img" width="56" height="56">
        <span>Fitness Center<small>ศูนย์ฟิตเนส มหาวิทยาลัยรังสิต</small></span>
      </RouterLink>
      <nav id="menu" class="menu" :class="{ open }" aria-label="Main">
        <!-- aria-current set by hand: RouterLink would mark every home-section link as the current page -->
        <RouterLink v-for="[to, label, page] in links" :key="label" :to="to" :aria-current="here(page) ? 'page' : null" @click="open = false">{{ label }}</RouterLink>
        <template v-if="showAuth && currentUser">
          <RouterLink class="mine" to="/dashboard" :aria-current="here('/dashboard') ? 'page' : null">Dashboard</RouterLink>
          <RouterLink v-if="isProfessor(currentUser)" class="mine" to="/booking" :aria-current="here('/booking') ? 'page' : null">Book</RouterLink>
        </template>
      </nav>
      <div v-if="showAuth" class="auth">
        <div v-if="currentUser" ref="acct" class="acct-hover" @keydown.esc="closeCard" @focusout="e => { if (e.relatedTarget && !acct?.contains(e.relatedTarget)) card = false; }">
          <button ref="pill" class="acct-pill" :class="{ out: !isInsider(currentUser) }" type="button" :aria-expanded="card" aria-controls="acct-card" :aria-label="`โปรไฟล์ของ ${currentUser.name}`" @click="card = !card">
            <i>{{ initials(currentUser.name) }}</i><span>{{ currentUser.name.split(' ')[0] }}</span>
          </button>
          <div id="acct-card" class="acct-card" :class="{ open: card }">
            <div>
              <div><span class="eyebrow">Profile · โปรไฟล์</span><h2>{{ currentUser.name }}</h2></div>
              <dl class="kv">
                <dt>ประเภท</dt><dd>{{ TYPE_TH[currentUser.type] }}</dd>
                <template v-if="isInsider(currentUser)"><dt>{{ currentUser.type === 'rsu_student' ? 'รหัสนักศึกษา' : 'รหัสบุคลากร' }}</dt><dd>{{ currentUser.rsuId || '—' }}</dd></template>
                <dt>อีเมล</dt><dd>{{ currentUser.email }}</dd>
                <dt>โทรศัพท์</dt><dd>{{ currentUser.phone || '—' }}</dd>
              </dl>
              <RouterLink class="btn btn-pink btn-block btn-sm" to="/dashboard">ไปที่แดชบอร์ด</RouterLink>
              <RouterLink v-if="isProfessor(currentUser)" class="btn btn-line btn-block btn-sm" to="/booking">จองเวลาสอน</RouterLink>
              <RouterLink v-if="cloud.staff" class="btn btn-line btn-block btn-sm" to="/staff">หน้าเจ้าหน้าที่</RouterLink>
              <div v-if="canViewAs" class="field"><label for="view-as">ดูเว็บในฐานะ (ผู้ดูแลระบบ)</label><select id="view-as" :value="viewAs || ''" @change="switchView($event.target.value)"><option value="">บัญชีจริงของฉัน</option><option v-for="(label, k) in VIEW_AS" :key="k" :value="k">{{ label }}</option></select></div>
              <button class="btn btn-line btn-block btn-sm" type="button" @click="editProfile">แก้ไขโปรไฟล์</button>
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
