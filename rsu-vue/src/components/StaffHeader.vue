<!-- Header for the staff area only: no public menu or member profile card. Staff are kept out of the public pages (see router.js). -->
<script setup>
import { useRouter } from 'vue-router';
import { RouterLink } from 'vue-router';
import { currentUser, signOut, canViewAs, viewAs, setViewAs, VIEW_AS, setStaffMode } from '../lib/app.js';
const router = useRouter();
function logout() { signOut(); router.push('/'); }
function toMember() { setStaffMode(false); router.push('/dashboard'); }   // same account, as a member
function switchView(v) { setViewAs(v); router.push('/dashboard'); }   // admins can still preview the member site as a role
</script>

<template>
  <header class="staff-header">
    <div class="wrap nav">
      <RouterLink class="logo" to="/staff">
        <img src="/img/rsu-logo-sm.png" alt="Rangsit University" class="logo-img" width="56" height="56">
        <span>Staff Office<small>ระบบเจ้าหน้าที่ ศูนย์ฟิตเนส</small></span>
      </RouterLink>
      <div class="auth staff-auth">
        <span v-if="currentUser" class="staff-who">{{ currentUser.name.split(' ')[0] }}</span>
        <label v-if="canViewAs" class="staff-viewas">
          <select :value="viewAs || ''" aria-label="ดูเว็บในฐานะ (ผู้ดูแลระบบ)" @change="switchView($event.target.value)"><option value="">ดูเว็บในฐานะ…</option><option v-for="(label, k) in VIEW_AS" :key="k" :value="k">{{ label }}</option></select>
        </label>
        <button v-if="currentUser" class="btn btn-line btn-sm" type="button" title="ใช้เว็บในฐานะสมาชิกด้วยบัญชีนี้" @click="toMember">หน้าสมาชิก</button>
        <button class="btn btn-line btn-sm" type="button" @click="logout">ออกจากระบบ</button>
      </div>
    </div>
  </header>
</template>
