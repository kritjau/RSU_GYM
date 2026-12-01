<!-- Edit a member's name, phone and RSU id. Members use it on their dashboard, staff on /staff/members.
     Call open(member); emits 'saved' after a successful save. -->
<script setup>
import { ref, reactive } from 'vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { updateMember } from '../lib/cloud.js';
import { saveUser, isInsider, toast } from '../lib/app.js';

const emit = defineEmits(['saved']);
const dlg = ref(null);
const f = reactive({ m: null, name: '', phone: '', rsuId: '', err: '', busy: false });

function open(m) {
  Object.assign(f, { m, name: m.name, phone: m.phone || '', rsuId: m.rsuId || '', err: '' });
  dlg.value.showModal();
}
defineExpose({ open });

async function save() {
  const ins = isInsider(f.m);
  const fields = { name: f.name.trim(), phone: f.phone.trim(), ...(ins ? { rsuId: f.rsuId.trim() } : {}) };
  if (!fields.name) { f.err = 'กรอกชื่อ'; return; }
  if (ins && !fields.rsuId) { f.err = 'กรอกรหัสนักศึกษาหรือบุคลากร'; return; }
  f.busy = true; f.err = '';
  try {
    if (firebaseEnabled) await updateMember(f.m.uid, fields);
    else saveUser({ ...f.m, ...fields });
    dlg.value.close(); toast('บันทึกข้อมูลแล้ว'); emit('saved');
  } catch (e) { f.err = e.message; } finally { f.busy = false; }
}
</script>

<template>
  <dialog ref="dlg" aria-labelledby="me-title">
    <form v-if="f.m" class="dlg" novalidate @submit.prevent="save">
      <div><span class="eyebrow">{{ f.m.email }}</span><h2 id="me-title">แก้ไขข้อมูล</h2></div>
      <div class="field"><label for="me-name">ชื่อ–นามสกุล</label><input id="me-name" v-model="f.name" autocomplete="name" required maxlength="100"></div>
      <div class="row2">
        <div class="field"><label for="me-phone">เบอร์โทร</label><input id="me-phone" v-model="f.phone" type="tel" autocomplete="tel" maxlength="30"></div>
        <div v-if="isInsider(f.m)" class="field"><label for="me-id">{{ f.m.type === 'rsu_student' ? 'รหัสนักศึกษา' : 'รหัสบุคลากร' }}</label><input id="me-id" v-model="f.rsuId" inputmode="numeric" maxlength="20"></div>
      </div>
      <p class="hint">เปลี่ยนอีเมลหรือประเภทสมาชิกไม่ได้ ติดต่อเจ้าหน้าที่ถ้าข้อมูลส่วนนี้ผิด</p>
      <p v-if="f.err" class="error" role="alert">{{ f.err }}</p>
      <button class="btn btn-pink btn-block" type="submit" :disabled="f.busy" :aria-busy="f.busy">{{ f.busy ? 'กำลังบันทึก…' : 'บันทึก' }}</button>
      <button class="btn btn-ghost btn-block" type="button" @click="dlg.close()">ยกเลิก</button>
    </form>
  </dialog>
</template>
