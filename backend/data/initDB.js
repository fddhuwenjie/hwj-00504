const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'campus_club.db');
try {
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  if (fs.existsSync(dbPath + '-shm')) fs.unlinkSync(dbPath + '-shm');
  if (fs.existsSync(dbPath + '-wal')) fs.unlinkSync(dbPath + '-wal');
} catch (e) { console.log('清理旧文件:', e.message); }

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

console.log('开始创建表...');
db.exec(`
CREATE TABLE students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_no TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  gender TEXT,
  major TEXT,
  grade TEXT,
  phone TEXT,
  email TEXT,
  total_points INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE clubs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  leader_id INTEGER REFERENCES students(id),
  contact TEXT,
  recruit_status TEXT DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE club_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  club_id INTEGER REFERENCES clubs(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member',
  status TEXT DEFAULT 'pending',
  applied_at TEXT,
  reviewed_at TEXT,
  UNIQUE(club_id, student_id)
);
CREATE TABLE venues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL,
  location TEXT
);
CREATE TABLE activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  club_id INTEGER REFERENCES clubs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  location TEXT,
  venue_id INTEGER REFERENCES venues(id),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  max_participants INTEGER NOT NULL,
  registration_deadline TEXT NOT NULL,
  activity_type TEXT,
  points INTEGER DEFAULT 0,
  poster_url TEXT,
  details TEXT,
  status TEXT DEFAULT 'published',
  checkin_token TEXT,
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id INTEGER REFERENCES activities(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  phone TEXT,
  remark TEXT,
  status TEXT DEFAULT 'registered',
  waitlist_order INTEGER,
  registered_at TEXT,
  cancelled_at TEXT,
  UNIQUE(activity_id, student_id)
);
CREATE TABLE checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id INTEGER REFERENCES activities(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'normal',
  checkin_time TEXT,
  points_awarded INTEGER DEFAULT 0,
  UNIQUE(activity_id, student_id)
);
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id INTEGER REFERENCES activities(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  organization_rating INTEGER NOT NULL,
  content_rating INTEGER NOT NULL,
  venue_rating INTEGER NOT NULL,
  comment TEXT,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  UNIQUE(activity_id, student_id)
);
CREATE TABLE retrospective_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  activity_id INTEGER REFERENCES activities(id) ON DELETE CASCADE UNIQUE,
  author_id INTEGER REFERENCES students(id),
  content TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT,
  is_read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE point_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  activity_id INTEGER REFERENCES activities(id),
  points INTEGER NOT NULL,
  reason TEXT,
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE TABLE admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  name TEXT
);
`);
console.log('表创建完成');

const clubCategories = ['学术', '体育', '艺术', '公益', '科技', '其他'];
const activityTypes = ['讲座', '比赛', '工作坊', '演出', '志愿服务', '培训', '沙龙'];
const majors = ['计算机科学', '软件工程', '电子信息', '机械工程', '土木工程', '工商管理', '金融学', '英语', '法学', '数学'];
const grades = ['大一', '大二', '大三', '大四', '研一', '研二'];
const genders = ['男', '女'];
const surnames = ['张', '王', '李', '赵', '陈', '刘', '杨', '黄', '周', '吴', '徐', '孙', '马', '朱', '胡', '林', '郭', '何', '高', '罗'];
const givenNames = ['伟', '芳', '娜', '敏', '静', '强', '磊', '军', '洋', '勇', '艳', '杰', '娟', '涛', '明', '超', '秀英', '霞', '平', '刚'];
const reviewComments = [
  '活动组织得很有序，内容充实，收获很大！',
  '讲师非常专业，讲解深入浅出，推荐参加。',
  '场地有点小，人太多了，但整体不错。',
  '希望下次活动时间能安排在周末。',
  '非常有意义的志愿活动，还会继续参加。',
  '环节设计有趣，互动性强，氛围很好。',
  '时间安排有点紧凑，希望能增加休息时间。',
  '第一次参加，体验很棒，认识了很多朋友。',
  '内容偏基础，希望能有进阶课程。',
  '工作人员很负责，签到引导都很到位。',
];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function pad(n, l = 2) { return String(n).padStart(l, '0'); }

function formatDate(dt) {
  return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate())
    + ' ' + pad(dt.getHours()) + ':' + pad(dt.getMinutes()) + ':00';
}

function addDays(base, days, hour = 9, minute = 0) {
  const d = new Date(base.getTime());
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

const today = new Date();
today.setHours(0, 0, 0, 0);

const venuesData = [
  { name: '大学生活动中心报告厅', capacity: 500, location: '东区1号楼' },
  { name: '第一教学楼101教室', capacity: 120, location: '教学区A栋' },
  { name: '图书馆多功能厅', capacity: 200, location: '图书馆3楼' },
  { name: '体育馆主馆', capacity: 1000, location: '体育中心' },
  { name: '艺术楼排练厅', capacity: 80, location: '艺术楼201' },
  { name: '创客空间实验室', capacity: 50, location: '工程楼B102' },
  { name: '学术交流中心会议室', capacity: 60, location: '行政楼5楼' },
  { name: '足球场', capacity: 200, location: '体育场西侧' },
];

const insertVenue = db.prepare('INSERT INTO venues (name, capacity, location) VALUES (?, ?, ?)');
venuesData.forEach(v => insertVenue.run(v.name, v.capacity, v.location));
console.log('插入场地:', venuesData.length);

const insertStudent = db.prepare('INSERT INTO students (student_no, name, gender, major, grade, phone, email, total_points) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
const students = [];
for (let i = 1; i <= 30; i++) {
  const name = pick(surnames) + pick(givenNames);
  const gender = pick(genders);
  const major = pick(majors);
  const grade = pick(grades);
  const phone = '138' + String(Math.floor(Math.random() * 100000000)).padStart(8, '0');
  const email = 'student' + String(i).padStart(4, '0') + '@campus.edu';
  const studentNo = '2024' + String(i).padStart(6, '0');
  const info = insertStudent.run(studentNo, name, gender, major, grade, phone, email, 0);
  students.push({ id: info.lastInsertRowid, name, phone });
}
console.log('插入学生:', students.length);

const insertAdmin = db.prepare('INSERT INTO admins (username, password, name) VALUES (?, ?, ?)');
insertAdmin.run('admin', 'admin123', '系统管理员');

const clubsData = [
  { name: '人工智能研究会', category: '科技', description: '探索AI前沿技术，组织机器学习、深度学习研讨活动，举办AI创新大赛。', contact: 'ai-club@campus.edu' },
  { name: '篮球协会', category: '体育', description: '推广篮球运动，组织校内联赛、友谊赛，提供专业训练指导。', contact: 'basketball@campus.edu' },
  { name: '合唱团', category: '艺术', description: '热爱歌唱的同学聚集地，定期排练，参与校内外文艺演出。', contact: 'choir@campus.edu' },
  { name: '青年志愿者协会', category: '公益', description: '组织支教、环保、社区服务等志愿活动，传递温暖与爱心。', contact: 'volunteer@campus.edu' },
  { name: '数学建模社', category: '学术', description: '培养数学建模能力，备战全国大学生数学建模竞赛。', contact: 'mcm@campus.edu' },
  { name: '话剧社', category: '艺术', description: '演绎经典与原创话剧，提供舞台表演、剧本创作培训。', contact: 'drama@campus.edu' },
  { name: '足球俱乐部', category: '体育', description: '足球爱好者的家园，组织训练和校内外赛事。', contact: 'soccer@campus.edu' },
  { name: '环保协会', category: '公益', description: '倡导绿色生活，开展环保宣传、植树、垃圾分类等活动。', contact: 'eco@campus.edu' },
  { name: '机器人创新实验室', category: '科技', description: '研发各类机器人，参加机器人竞赛，探索智能硬件。', contact: 'robot@campus.edu' },
  { name: '摄影协会', category: '其他', description: '分享摄影技巧，组织外拍活动，记录校园美好瞬间。', contact: 'photo@campus.edu' },
];

const insertClub = db.prepare('INSERT INTO clubs (name, category, description, leader_id, contact, recruit_status) VALUES (?, ?, ?, ?, ?, ?)');
const insertMember = db.prepare('INSERT INTO club_members (club_id, student_id, role, status, applied_at, reviewed_at) VALUES (?, ?, ?, ?, ?, ?)');
const clubs = [];

clubsData.forEach((c, idx) => {
  const leader = students[idx];
  const clubInfo = insertClub.run(c.name, c.category, c.description, leader.id, c.contact, pick(['open', 'open', 'open', 'closed']));
  const clubId = clubInfo.lastInsertRowid;
  clubs.push({ id: clubId, name: c.name });
  insertMember.run(clubId, leader.id, 'leader', 'approved',
    formatDate(addDays(today, -60, 10, 0)),
    formatDate(addDays(today, -59, 10, 0))
  );
  const memberCount = 5 + Math.floor(Math.random() * 10);
  const usedIds = new Set([leader.id]);
  for (let m = 0; m < memberCount; m++) {
    let sid;
    let tries = 0;
    do {
      sid = students[Math.floor(Math.random() * students.length)].id;
      tries++;
      if (tries > 100) break;
    } while (usedIds.has(sid));
    if (usedIds.has(sid)) continue;
    usedIds.add(sid);
    const status = Math.random() > 0.2 ? 'approved' : 'pending';
    insertMember.run(clubId, sid, 'member', status,
      formatDate(addDays(today, -50 + m, 9, 0)),
      status === 'approved' ? formatDate(addDays(today, -49 + m, 10, 0)) : null
    );
  }
});
console.log('插入社团:', clubs.length);

const insertActivity = db.prepare(`INSERT INTO activities
  (club_id, title, location, venue_id, start_time, end_time, max_participants, registration_deadline,
   activity_type, points, poster_url, details, status, checkin_token)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const insertRegistration = db.prepare(`INSERT INTO registrations
  (activity_id, student_id, phone, remark, status, waitlist_order, registered_at, cancelled_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
const insertCheckin = db.prepare(`INSERT INTO checkins
  (activity_id, student_id, status, checkin_time, points_awarded) VALUES (?, ?, ?, ?, ?)`);
const insertPointRecord = db.prepare(`INSERT INTO point_records
  (student_id, activity_id, points, reason) VALUES (?, ?, ?, ?)`);
const insertNotification = db.prepare(`INSERT INTO notifications
  (student_id, title, content) VALUES (?, ?, ?)`);
const updateStudentPoints = db.prepare('UPDATE students SET total_points = total_points + ? WHERE id = ?');
const insertReview = db.prepare(`INSERT INTO reviews
  (activity_id, student_id, organization_rating, content_rating, venue_rating, comment) VALUES (?, ?, ?, ?, ?, ?)`);
function genToken() {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}

const activityTitles = [
  { title: 'AI入门工作坊：从零构建你的第一个神经网络', type: '工作坊', points: 5, days: -14, hour: 14 },
  { title: '校园篮球联赛开幕战', type: '比赛', points: 8, days: -12, hour: 18 },
  { title: '春之声合唱音乐会', type: '演出', points: 10, days: -10, hour: 19 },
  { title: '敬老院探访志愿活动', type: '志愿服务', points: 6, days: -9, hour: 9 },
  { title: '数学建模竞赛赛前培训', type: '培训', points: 5, days: -8, hour: 15 },
  { title: '原创话剧《青春纪》公演', type: '演出', points: 12, days: -7, hour: 19 },
  { title: '足球友谊赛 vs 校队', type: '比赛', points: 6, days: -6, hour: 16 },
  { title: '世界地球日·校园植树活动', type: '志愿服务', points: 5, days: -5, hour: 9 },
  { title: '机器人设计大赛宣讲会', type: '讲座', points: 4, days: -4, hour: 14 },
  { title: '校园风光摄影外拍', type: '沙龙', points: 3, days: -3, hour: 8 },
  { title: '大模型应用开发实战', type: '工作坊', points: 8, days: -2, hour: 13 },
  { title: '三分球投篮大赛', type: '比赛', points: 5, days: -1, hour: 17 },
  { title: '声乐大师公开课', type: '培训', points: 6, days: 0, hour: 15 },
  { title: '山区支教招募宣讲会', type: '讲座', points: 4, days: 1, hour: 14 },
  { title: '数学建模经验分享会', type: '沙龙', points: 3, days: 2, hour: 19 },
  { title: '演员招募试镜会', type: '培训', points: 3, days: 3, hour: 14 },
  { title: '女足训练营开营', type: '培训', points: 5, days: 4, hour: 16 },
  { title: '垃圾分类知识竞赛', type: '比赛', points: 4, days: 5, hour: 14 },
  { title: 'Arduino智能小车制作', type: '工作坊', points: 7, days: 7, hour: 10 },
  { title: '手机摄影后期技巧讲座', type: '讲座', points: 3, days: 10, hour: 19 },
];

const insertActivityTx = db.transaction(() => {
  activityTitles.forEach((a, i) => {
    const clubId = clubs[i % clubs.length].id;
    const clubName = clubs[i % clubs.length].name;
    const venueIdx = i % venuesData.length;
    const venue = venuesData[venueIdx];
    const start = addDays(today, a.days, a.hour, 0);
    const durationMin = 90 + Math.floor(Math.random() * 120);
    const end = new Date(start.getTime() + durationMin * 60 * 1000);
    const deadline = new Date(start.getTime() - (1 + Math.floor(Math.random() * 5)) * 86400 * 1000);
    const maxP = Math.min(venue.capacity, 30 + Math.floor(Math.random() * 70));
    const status = a.days < -1 ? 'ended' : (a.days <= 0 ? 'ongoing' : 'published');
    const token = (status === 'ended' || status === 'ongoing') ? genToken() : null;

    const actInfo = insertActivity.run(
      clubId, a.title, venue.name, venueIdx + 1,
      formatDate(start), formatDate(end), maxP, formatDate(deadline),
      a.type, a.points,
      'https://picsum.photos/seed/act' + i + '/800/400',
      a.title + '详细介绍：本次活动由' + clubName + '主办，欢迎各位同学踊跃参加！活动内容丰富，不容错过。',
      status, token
    );
    const actId = actInfo.lastInsertRowid;

    const regCount = Math.floor(maxP * (0.6 + Math.random() * 0.5));
    const usedStudentIds = new Set();
    const waitlistStart = maxP;

    for (let r = 0; r < regCount; r++) {
      let sid;
      let tries = 0;
      do {
        sid = students[Math.floor(Math.random() * students.length)].id;
        tries++;
        if (tries > 200) break;
      } while (usedStudentIds.has(sid));
      if (usedStudentIds.has(sid)) continue;
      usedStudentIds.add(sid);
      const stu = students.find(s => s.id === sid);

      if (Math.random() < 0.08) {
        const regTime = addDays(deadline, -1, 10 + Math.floor(Math.random() * 8));
        const cancelTime = addDays(regTime, 1, 10);
        insertRegistration.run(actId, sid, stu.phone, '', 'cancelled', null, formatDate(regTime), formatDate(cancelTime));
        continue;
      }

      let waitOrder = null;
      let regStatus = 'registered';
      if (r >= waitlistStart) {
        waitOrder = r - waitlistStart + 1;
        regStatus = 'waitlist';
      }
      const regDay = Math.floor(-1 - Math.random() * 5);
      const regTime = addDays(deadline, regDay, 9 + Math.floor(Math.random() * 10));

      insertRegistration.run(actId, sid, stu.phone, r % 5 === 0 ? '第一次参加，请多关照！' : '', regStatus, waitOrder, formatDate(regTime), null);

      if (status === 'ended' && regStatus === 'registered' && Math.random() > 0.15) {
        const late = Math.random() < 0.15;
        const checkinOffsetMin = late ? (20 + Math.floor(Math.random() * 30)) : (-10 + Math.floor(Math.random() * 25));
        const checkinTime = new Date(start.getTime() + checkinOffsetMin * 60 * 1000);
        insertCheckin.run(actId, sid, late ? 'late' : 'normal', formatDate(checkinTime), a.points);
        if (a.points > 0) {
          updateStudentPoints.run(a.points, sid);
          insertPointRecord.run(sid, actId, a.points, '参加活动：' + a.title + (late ? '（迟到）' : ''));
        }
        if (Math.random() > 0.3) {
          const orgR = 3 + Math.floor(Math.random() * 3);
          const conR = 3 + Math.floor(Math.random() * 3);
          const venR = 3 + Math.floor(Math.random() * 3);
          insertReview.run(actId, sid, orgR, conR, venR, Math.random() > 0.4 ? pick(reviewComments) : '');
        }
      }
    }

    if (status === 'ended') {
      const notifStu = students[(i * 3) % students.length];
      insertNotification.run(notifStu.id, '活动回顾：' + a.title, '感谢您的参与，请对活动进行评价！');
    }

    process.stdout.write('\r插入活动: ' + (i + 1) + '/' + activityTitles.length);
  });
});

insertActivityTx();
console.log('\n活动数据插入完成');

db.close();
console.log('');
console.log('========================================');
console.log('  ✅ 数据库初始化完成！');
console.log('========================================');
console.log('  🎯 社团: 10');
console.log('  👨‍🎓 学生: 30');
console.log('  📅 活动: 20');
console.log('========================================');
console.log('  👤 管理员: admin / admin123');
console.log('  🎓 学号范围: 2024000001 ~ 2024000030');
console.log('========================================');
