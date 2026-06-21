const express = require('express');
const router = express.Router();

function addNotification(db, student_id, title, content) {
  db.prepare('INSERT INTO notifications (student_id, title, content) VALUES (?, ?, ?)').run(student_id, title, content);
}

router.get('/', (req, res) => {
  const { activity_id, student_id, status } = req.query;
  let sql = `SELECT r.*, s.name as student_name, s.student_no, s.major, s.grade,
    a.title as activity_title, a.start_time, a.end_time, a.registration_deadline, a.status as activity_status,
    ch.status as checkin_status, ch.checkin_time, ch.points_awarded
    FROM registrations r
    LEFT JOIN students s ON r.student_id = s.id
    LEFT JOIN activities a ON r.activity_id = a.id
    LEFT JOIN checkins ch ON ch.activity_id = r.activity_id AND ch.student_id = r.student_id
    WHERE 1=1`;
  const params = [];
  if (activity_id) { sql += ' AND r.activity_id = ?'; params.push(activity_id); }
  if (student_id) { sql += ' AND r.student_id = ?'; params.push(student_id); }
  if (status) { sql += ' AND r.status = ?'; params.push(status); }
  sql += ' ORDER BY r.registered_at DESC';
  const list = req.db.prepare(sql).all(...params);
  res.json(list);
});

router.post('/', (req, res) => {
  const { activity_id, student_id, phone, remark } = req.body;
  if (!activity_id || !student_id) return res.status(400).json({ error: '活动ID和学生ID必填' });

  const activity = req.db.prepare('SELECT * FROM activities WHERE id = ?').get(activity_id);
  if (!activity) return res.status(404).json({ error: '活动不存在' });
  if (activity.status === 'cancelled') return res.status(400).json({ error: '活动已取消' });
  if (new Date(activity.registration_deadline) < new Date()) {
    return res.status(400).json({ error: '报名已截止' });
  }

  const student = req.db.prepare('SELECT name, phone as stu_phone FROM students WHERE id = ?').get(student_id);
  if (!student) return res.status(404).json({ error: '学生不存在' });

  const registeredCount = req.db.prepare(
    "SELECT COUNT(*) as cnt FROM registrations WHERE activity_id = ? AND status = 'registered'"
  ).get(activity_id).cnt;

  const waitlistCount = req.db.prepare(
    "SELECT COUNT(*) as cnt FROM registrations WHERE activity_id = ? AND status = 'waitlist'"
  ).get(activity_id).cnt;

  let status = 'registered';
  let waitlist_order = null;

  if (registeredCount >= activity.max_participants) {
    status = 'waitlist';
    waitlist_order = waitlistCount + 1;
  }

  const now = new Date();
  const nowStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
    + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');

  try {
    req.db.prepare(`INSERT INTO registrations
      (activity_id, student_id, phone, remark, status, waitlist_order, registered_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(activity_id, student_id, phone || student.stu_phone || '', remark || '', status, waitlist_order, nowStr);
  } catch (e) {
    return res.status(400).json({ error: '已经报名过该活动' });
  }

  const msg = status === 'waitlist'
    ? `报名成功！当前人数已满，您已进入候补队列，顺序第${waitlist_order}位。如有空位会自动通知您。`
    : '报名成功！';

  addNotification(req.db, student_id, status === 'waitlist' ? '候补报名成功' : '活动报名成功',
    `活动：${activity.title}\n${msg}`);

  res.json({ status, waitlist_order, message: msg, registered_at: nowStr });
});

router.post('/:id/cancel', (req, res) => {
  const reg = req.db.prepare('SELECT * FROM registrations WHERE id = ?').get(req.params.id);
  if (!reg) return res.status(404).json({ error: '报名记录不存在' });
  if (reg.status === 'cancelled') return res.status(400).json({ error: '已取消' });

  const now = new Date();
  const nowStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
    + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');

  req.db.prepare(`UPDATE registrations SET status = 'cancelled', cancelled_at = ?,
    waitlist_order = NULL WHERE id = ?`).run(nowStr, req.params.id);

  const activity = req.db.prepare('SELECT * FROM activities WHERE id = ?').get(reg.activity_id);
  addNotification(req.db, reg.student_id, '报名已取消', `活动：${activity.title}`);

  if (reg.status === 'registered') {
    const nextWaitlist = req.db.prepare(`SELECT * FROM registrations
      WHERE activity_id = ? AND status = 'waitlist' ORDER BY waitlist_order ASC LIMIT 1`).get(reg.activity_id);
    if (nextWaitlist) {
      const promotedNowStr = nowStr;
      req.db.prepare(`UPDATE registrations SET status = 'registered', waitlist_order = NULL, registered_at = ? WHERE id = ?`)
        .run(promotedNowStr, nextWaitlist.id);
      req.db.prepare(`UPDATE registrations SET waitlist_order = waitlist_order - 1
        WHERE activity_id = ? AND status = 'waitlist' AND waitlist_order > ?`)
        .run(reg.activity_id, nextWaitlist.waitlist_order);
      const promotedStu = req.db.prepare('SELECT name FROM students WHERE id = ?').get(nextWaitlist.student_id);
      addNotification(req.db, nextWaitlist.student_id, '🎉 候补转正确认！',
        `活动：${activity.title}\n您已从候补队列转为正式报名，请准时参加！`);
    }
  }

  res.json({ message: '取消成功' });
});

module.exports = router;
