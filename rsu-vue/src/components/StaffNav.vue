<!-- Switch between the two staff pages. RouterLink marks the current one with aria-current="page". -->
<template>
  <nav class="staff-nav" aria-label="เมนูเจ้าหน้าที่">
    <RouterLink to="/counter">หน้าเคาน์เตอร์<small>รับเงินสด · บัตรสมาชิก</small></RouterLink>
    <RouterLink to="/admin">ผู้ดูแลระบบ<small>สิทธิ์เจ้าหน้าที่ · สิทธิ์จองของอาจารย์</small></RouterLink>
  </nav>
</template>
