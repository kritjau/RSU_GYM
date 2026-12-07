<!-- Switch between the staff pages. RouterLink marks the current one with aria-current="page". -->
<template>
  <nav class="staff-nav" aria-label="เมนูเจ้าหน้าที่">
    <RouterLink to="/staff/counter">หน้าเคาน์เตอร์<small>รับเงินสด · ประวัติรับเงิน</small></RouterLink>
    <RouterLink to="/staff/members">สมาชิก<small>สถานะบัตร · แก้ไขข้อมูล</small></RouterLink>
    <RouterLink to="/staff/bookings">การจอง<small>อาจารย์ที่จองแต่ละรอบ</small></RouterLink>
    <RouterLink to="/staff/content">เนื้อหาเว็บ<small>ข่าว · กิจกรรม · อุปกรณ์</small></RouterLink>
    <RouterLink to="/staff/admin">ผู้ดูแลระบบ<small>สิทธิ์ · ราคา · ลิงก์โซเชียล</small></RouterLink>
  </nav>
</template>
