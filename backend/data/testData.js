const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'campus_club.db');

if (!fs.existsSync(dbPath)) {
  console.log('❌ 数据库不存在，请先运行 initDB.js 初始化数据库');
  process.exit(1);
}

const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

function pad(n, l) { l = l || 2; return String(n).padStart(l, '0'); }

function formatDate(dt) {
  return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate())
    + ' ' + pad(dt.getHours()) + ':' + pad(dt.getMinutes()) + ':00';
}

function addDays(base, days, hour, minute) {
  hour = hour || 9; minute = minute || 0;
  const d = new Date(base.getTime());
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

const today = new Date();
today.setHours(0, 0, 0, 0);

console.log('========================================');
console.log('  🧪 开始插入测试验证数据');
console.log('========================================\n');

const students = db.prepare('SELECT id, name FROM students ORDER BY id LIMIT 10').all();
if (students.length < 10) {
  console.log('❌ 学生数据不足，请先运行 initDB.js');
  process.exit(1);
}

const clubs = db.prepare('SELECT id, name FROM clubs ORDER BY id LIMIT 5').all();

const insertActivity = db.prepare(`INSERT INTO activities
  (club_id, title, location, venue_id, start_time, end_time, max_participants, registration_deadline,
   activity_type, points, poster_url, details, status, checkin_token)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', NULL)`);

const insertRegistration = db.prepare(`INSERT INTO registrations
  (activity_id, student_id, phone, remark, status, waitlist_order, registered_at, cancelled_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

const insertCheckin = db.prepare(`INSERT INTO checkins
  (activity_id, student_id, status, checkin_time, points_awarded) VALUES (?, ?, ?, ?, ?)`);

const testActivities = [];

console.log('📋 场景1: 创建未截止报名的活动（registration_open）');
const futureActStart = addDays(today, 7, 14, 0);
const futureActEnd = addDays(today, 7, 17, 0);
const futureActDeadline = addDays(today, 5, 23, 59);
const futureAct = insertActivity.run(
  clubs[0].id,
  '【测试】未来编程挑战赛（可报名状态验证）',
  '创客空间实验室',
  6,
  formatDate(futureActStart),
  formatDate(futureActEnd),
  5,
  formatDate(futureActDeadline),
  '比赛',
  10,
  'https://picsum.photos/seed/testopen/800/400',
  '【测试活动】验证报名中状态，报名未截止，可正常报名。'
);
testActivities.push({ id: futureAct.lastInsertRowid, title: '编程挑战赛' });
console.log(`   ✅ 活动ID: ${futureAct.lastInsertRowid}`);
console.log(`      报名截止: ${formatDate(futureActDeadline)}`);
console.log(`      活动开始: ${formatDate(futureActStart)}`);
console.log(`      状态应为: registration_open (报名中)`);

for (let i = 0; i < 3; i++) {
  const stu = students[i];
  insertRegistration.run(
    futureAct.lastInsertRowid, stu.id, '1380000000' + i,
    i === 0 ? '测试报名数据' : '',
    'registered', null,
    formatDate(addDays(today, -1, 10 + i, 30)),
    null
  );
  console.log(`   ✅ 学生 ${stu.name} 已报名，报名时间已记录`);
}
console.log('');

console.log('📋 场景2: 创建已截止报名但未开始的活动（registration_closed）');
const closedActStart = addDays(today, 3, 15, 0);
const closedActEnd = addDays(today, 3, 18, 0);
const closedActDeadline = addDays(today, -1, 23, 59);
const closedAct = insertActivity.run(
  clubs[1].id,
  '【测试】报名已截止活动验证',
  '第一教学楼101教室',
  2,
  formatDate(closedActStart),
  formatDate(closedActEnd),
  50,
  formatDate(closedActDeadline),
  '讲座',
  5,
  'https://picsum.photos/seed/testclosed/800/400',
  '【测试活动】报名已截止验证，不能再报名，但活动尚未开始。'
);
testActivities.push({ id: closedAct.lastInsertRowid, title: '报名已截止活动' });
console.log(`   ✅ 活动ID: ${closedAct.lastInsertRowid}`);
console.log(`      报名截止: ${formatDate(closedActDeadline)} (已过去)`);
console.log(`      活动开始: ${formatDate(closedActStart)}`);
console.log(`      状态应为: registration_closed (报名已截止)`);

for (let i = 3; i < 6; i++) {
  const stu = students[i];
  insertRegistration.run(
    closedAct.lastInsertRowid, stu.id, '1380000000' + i,
    '',
    'registered', null,
    formatDate(addDays(today, -3, 14, i * 10)),
    null
  );
  console.log(`   ✅ 学生 ${stu.name} 已报名（截止前报名）`);
}
console.log('');

console.log('📋 场景3: 创建进行中的活动（ongoing）');
const curHour = new Date().getHours();
const ongoingActStart = addDays(today, 0, curHour - 1, 0);
const ongoingActEnd = addDays(today, 0, curHour + 2, 0);
const ongoingActDeadline = addDays(today, -2, 23, 59);
const ongoingAct = insertActivity.run(
  clubs[2].id,
  '【测试】进行中活动验证',
  '大学生活动中心报告厅',
  1,
  formatDate(ongoingActStart),
  formatDate(ongoingActEnd),
  100,
  formatDate(ongoingActDeadline),
  '演出',
  8,
  'https://picsum.photos/seed/testongoing/800/400',
  '【测试活动】当前正在进行中，验证进行中状态展示。'
);
testActivities.push({ id: ongoingAct.lastInsertRowid, title: '进行中活动' });
console.log(`   ✅ 活动ID: ${ongoingAct.lastInsertRowid}`);
console.log(`      活动时间: ${formatDate(ongoingActStart)} ~ ${formatDate(ongoingActEnd)}`);
console.log(`      状态应为: ongoing (进行中)`);

for (let i = 6; i < 9; i++) {
  const stu = students[i];
  const regTime = formatDate(addDays(today, -2, 9 + i, 0));
  insertRegistration.run(
    ongoingAct.lastInsertRowid, stu.id, '1390000000' + i,
    '',
    'registered', null,
    regTime,
    null
  );
  if (i < 8) {
    const checkinTime = formatDate(addDays(ongoingActStart, 0, curHour, (i - 5) * 10));
    insertCheckin.run(
      ongoingAct.lastInsertRowid, stu.id,
      i === 7 ? 'late' : 'normal',
      checkinTime,
      8
    );
    console.log(`   ✅ 学生 ${stu.name} 已签到，签到时间: ${checkinTime}`);
  } else {
    console.log(`   ✅ 学生 ${stu.name} 已报名但未签到`);
  }
}
console.log('');

console.log('📋 场景4: 创建已结束的活动（ended）');
const endedActStart = addDays(today, -5, 14, 0);
const endedActEnd = addDays(today, -5, 17, 0);
const endedActDeadline = addDays(today, -7, 23, 59);
const endedAct = insertActivity.run(
  clubs[3].id,
  '【测试】已结束活动验证',
  '图书馆多功能厅',
  3,
  formatDate(endedActStart),
  formatDate(endedActEnd),
  3,
  formatDate(endedActDeadline),
  '志愿服务',
  6,
  'https://picsum.photos/seed/testended/800/400',
  '【测试活动】已结束活动，验证已结束状态展示及签到数据统计。'
);
testActivities.push({ id: endedAct.lastInsertRowid, title: '已结束活动' });
console.log(`   ✅ 活动ID: ${endedAct.lastInsertRowid}`);
console.log(`      活动时间: ${formatDate(endedActStart)} ~ ${formatDate(endedActEnd)} (已过去)`);
console.log(`      状态应为: ended (已结束)`);

const stu1 = students[0];
const stu2 = students[1];
const stu3 = students[2];

insertRegistration.run(endedAct.lastInsertRowid, stu1.id, '13811111111', '', 'registered', null,
  formatDate(addDays(today, -8, 10, 0)), null);
insertRegistration.run(endedAct.lastInsertRowid, stu2.id, '13822222222', '', 'registered', null,
  formatDate(addDays(today, -8, 11, 0)), null);
insertRegistration.run(endedAct.lastInsertRowid, stu3.id, '13833333333', '', 'waitlist', 1,
  formatDate(addDays(today, -8, 12, 0)), null);

const checkin1 = formatDate(addDays(endedActStart, 0, 13, 55));
const checkin2 = formatDate(addDays(endedActStart, 0, 14, 20));
insertCheckin.run(endedAct.lastInsertRowid, stu1.id, 'normal', checkin1, 6);
insertCheckin.run(endedAct.lastInsertRowid, stu2.id, 'late', checkin2, 6);
console.log(`   ✅ 学生 ${stu1.name} 正常签到: ${checkin1}`);
console.log(`   ✅ 学生 ${stu2.name} 迟到签到: ${checkin2}`);
console.log(`   ✅ 学生 ${stu3.name} 候补（验证候补转正功能）`);
console.log('');

console.log('📋 场景5: 候补转正场景验证');
const waitlistActStart = addDays(today, 10, 9, 0);
const waitlistActEnd = addDays(today, 10, 12, 0);
const waitlistActDeadline = addDays(today, 8, 23, 59);
const waitlistAct = insertActivity.run(
  clubs[4].id,
  '【测试】候补转正验证活动',
  '足球场',
  8,
  formatDate(waitlistActStart),
  formatDate(waitlistActEnd),
  2,
  formatDate(waitlistActDeadline),
  '培训',
  5,
  'https://picsum.photos/seed/testwaitlist/800/400',
  '【测试活动】仅2人上限，验证候补转正逻辑。'
);
testActivities.push({ id: waitlistAct.lastInsertRowid, title: '候补转正活动' });
console.log(`   ✅ 活动ID: ${waitlistAct.lastInsertRowid} - 人数上限: 2`);
console.log(`      报名截止: ${formatDate(waitlistActDeadline)}`);
console.log(`      状态应为: registration_open (报名中)`);

const regTime1 = formatDate(addDays(today, -1, 9, 0));
const regTime2 = formatDate(addDays(today, -1, 10, 0));
const regTime3 = formatDate(addDays(today, -1, 11, 0));
const regTime4 = formatDate(addDays(today, -1, 12, 0));

insertRegistration.run(waitlistAct.lastInsertRowid, students[4].id, '13844444444', '', 'registered', null, regTime1, null);
insertRegistration.run(waitlistAct.lastInsertRowid, students[5].id, '13855555555', '', 'registered', null, regTime2, null);
insertRegistration.run(waitlistAct.lastInsertRowid, students[6].id, '13866666666', '', 'waitlist', 1, regTime3, null);
insertRegistration.run(waitlistAct.lastInsertRowid, students[7].id, '13877777777', '', 'waitlist', 2, regTime4, null);
console.log(`   ✅ 正式报名2人（满员）: ${students[4].name}, ${students[5].name}`);
console.log(`   ✅ 候补2人: ${students[6].name}(#1), ${students[7].name}(#2)`);
console.log(`   ℹ️  取消${students[4].name}的报名后，${students[6].name}应自动转正`);
console.log('');

console.log('📋 场景6: 已取消活动验证（cancelled）');
const cancelledActStart = addDays(today, 5, 14, 0);
const cancelledActEnd = addDays(today, 5, 17, 0);
const cancelledActDeadline = addDays(today, 3, 23, 59);
const cancelledActInfo = db.prepare(`INSERT INTO activities
  (club_id, title, location, venue_id, start_time, end_time, max_participants, registration_deadline,
   activity_type, points, poster_url, details, status, checkin_token)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'cancelled', NULL)`).run(
  clubs[0].id,
  '【测试】已取消活动验证',
  '艺术楼排练厅',
  5,
  formatDate(cancelledActStart),
  formatDate(cancelledActEnd),
  30,
  formatDate(cancelledActDeadline),
  '沙龙',
  3,
  'https://picsum.photos/seed/testcancelled/800/400',
  '【测试活动】已取消活动展示。'
);
testActivities.push({ id: cancelledActInfo.lastInsertRowid, title: '已取消活动' });
console.log(`   ✅ 活动ID: ${cancelledActInfo.lastInsertRowid}`);
console.log(`      状态应为: cancelled (已取消)`);
console.log('');

console.log('📋 场景7: 手动签到时间记录（用于验证统计趋势）');
const trendActStart = addDays(today, -3, 19, 0);
const trendActEnd = addDays(today, -3, 21, 0);
const trendActDeadline = addDays(today, -5, 23, 59);
const trendAct = insertActivity.run(
  clubs[1].id,
  '【测试】统计趋势验证活动',
  '体育馆主馆',
  4,
  formatDate(trendActStart),
  formatDate(trendActEnd),
  50,
  formatDate(trendActDeadline),
  '比赛',
  8,
  'https://picsum.photos/seed/testtrend/800/400',
  '【测试活动】用于验证签到对统计趋势的影响。'
);
testActivities.push({ id: trendAct.lastInsertRowid, title: '统计趋势活动' });

const trendRegTime1 = formatDate(addDays(today, -6, 14, 0));
const trendRegTime2 = formatDate(addDays(today, -6, 15, 0));
const trendCheckin1 = formatDate(addDays(trendActStart, 0, 18, 55));
const trendCheckin2 = formatDate(addDays(trendActStart, 0, 19, 5));

insertRegistration.run(trendAct.lastInsertRowid, students[8].id, '13888888888', '测试统计', 'registered', null, trendRegTime1, null);
insertRegistration.run(trendAct.lastInsertRowid, students[9].id, '13899999999', '', 'registered', null, trendRegTime2, null);
insertCheckin.run(trendAct.lastInsertRowid, students[8].id, 'normal', trendCheckin1, 8);
insertCheckin.run(trendAct.lastInsertRowid, students[9].id, 'normal', trendCheckin2, 8);

db.prepare('UPDATE students SET total_points = total_points + 8 WHERE id IN (?, ?)').run(students[8].id, students[9].id);
db.prepare('INSERT INTO point_records (student_id, activity_id, points, reason) VALUES (?, ?, ?, ?)')
  .run(students[8].id, trendAct.lastInsertRowid, 8, '参加活动「统计趋势验证活动」');
db.prepare('INSERT INTO point_records (student_id, activity_id, points, reason) VALUES (?, ?, ?, ?)')
  .run(students[9].id, trendAct.lastInsertRowid, 8, '参加活动「统计趋势验证活动」');

console.log(`   ✅ 活动ID: ${trendAct.lastInsertRowid} - 2人报名并签到`);
console.log(`   ✅ 报名时间: ${trendRegTime1}, ${trendRegTime2}`);
console.log(`   ✅ 签到时间: ${trendCheckin1}, ${trendCheckin2}`);
console.log('');

console.log('========================================');
console.log('  ✅ 测试数据插入完成！');
console.log('========================================');
console.log('');
console.log('📊 测试活动汇总:');
testActivities.forEach((a, i) => {
  console.log(`  ${i + 1}. ${a.title} (ID: ${a.id})`);
});
console.log('');
console.log('🔍 验证方法:');
console.log('  1. 打开首页/活动列表，查看各活动状态是否正确显示');
console.log('  2. 进入活动详情页，查看报名学生列表的签到状态和时间');
console.log('  3. 使用筛选功能验证报名状态和签到状态');
console.log(`  4. 学生ID: ${students.map(s => s.id).join(', ')}`);
console.log(`  5. 学号范围: 2024000001 ~ 2024000010`);
console.log('  6. 管理员账号: admin / admin123');
console.log('');
console.log('🎯 预期状态:');
console.log(`  - 活动${futureAct.lastInsertRowid}: 报名中 (registration_open)`);
console.log(`  - 活动${closedAct.lastInsertRowid}: 报名已截止 (registration_closed)`);
console.log(`  - 活动${ongoingAct.lastInsertRowid}: 进行中 (ongoing)`);
console.log(`  - 活动${endedAct.lastInsertRowid}: 已结束 (ended)`);
console.log(`  - 活动${waitlistAct.lastInsertRowid}: 报名中，可验证候补转正`);
console.log(`  - 活动${cancelledActInfo.lastInsertRowid}: 已取消 (cancelled)`);
console.log('');

db.close();
