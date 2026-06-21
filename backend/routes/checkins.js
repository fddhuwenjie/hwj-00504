const express = require('express');
const router = express.Router();

function addNotification(db, student_id, title, content) {
  db.prepare('INSERT INTO notifications (student_id, title, content) VALUES (?, ?, ?)').run(student_id, title, content);
}

router.get('/', (req, res) => {
  const { activity_id, student_id } = req.query;
  let sql = `SELECT ch.*, s.name as student_name, s.student_no, a.title as activity_title
    FROM checkins ch
    LEFT JOIN students s ON ch.student_id = s.id
    LEFT JOIN activities a ON ch.activity_id = a.id WHERE 1=1`;
  const params = [];
  if (activity_id) { sql += ' AND ch.activity_id = ?'; params.push(activity_id); }
  if (student_id) { sql += ' AND ch.student_id = ?'; params.push(student_id); }
  sql += ' ORDER BY ch.checkin_time DESC';
  const list = req.db.prepare(sql).all(...params);
  res.json(list);
});

router.post('/verify-token', (req, res) => {
  const { token, student_id, activity_id } = req.body;
  if (!token) return res.status(400).json({ error: '签到码必填' });

  let activity;
  if (activity_id) {
    activity = req.db.prepare('SELECT * FROM activities WHERE id = ?').get(activity_id);
  } else {
    activity = req.db.prepare('SELECT * FROM activities WHERE checkin_token = ?').get(token);
  }

  if (!activity) return res.status(404).json({ error: '无效签到码或活动不存在' });
  if (activity.checkin_token !== token) return res.status(400).json({ error: '签到码错误' });

  if (!student_id) {
    return res.json({ activity_id: activity.id, activity_title: activity.title, valid: true });
  }

  const registration = req.db.prepare(
    "SELECT * FROM registrations WHERE activity_id = ? AND student_id = ? AND status = 'registered'"
  ).get(activity.id, student_id);
  if (!registration) return res.status(400).json({ error: '未报名该活动，无法签到' });

  const start = new Date(activity.start_time);
  const now = new Date();
  const diffMin = (now - start) / 60000;
  let status = 'normal';
  let msg = '签到成功';

  if (diffMin > 15) {
    status = 'late';
    msg = '签到成功（迟到）';
  } else if (diffMin < -30) {
    return res.status(400).json({ error: '签到尚未开始，请在活动开始前30分钟内签到' });
  }

  const checkinTimeStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
    + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');

  try {
    req.db.prepare(`INSERT INTO checkins (activity_id, student_id, status, checkin_time, points_awarded)
      VALUES (?, ?, ?, ?, ?)`).run(activity.id, student_id, status, checkinTimeStr, activity.points);
    if (activity.points > 0) {
      req.db.prepare('UPDATE students SET total_points = total_points + ? WHERE id = ?').run(activity.points, student_id);
      req.db.prepare(`INSERT INTO point_records (student_id, activity_id, points, reason)
        VALUES (?, ?, ?, ?)`).run(student_id, activity.id, activity.points,
          `参加活动「${activity.title}」${status === 'late' ? '（迟到）' : ''}`);
    }
    addNotification(req.db, student_id, '签到完成，积分已发放',
      `活动：${activity.title}\n状态：${status === 'late' ? '迟到' : '正常'}\n签到时间：${checkinTimeStr}\n获得积分：${activity.points}`);
  } catch (e) {
    return res.status(400).json({ error: '已完成签到' });
  }

  res.json({ status, message: msg, points_awarded: activity.points, checkin_time: checkinTimeStr });
});

router.post('/manual', (req, res) => {
  const { activity_id, student_ids, late_ids = [], checkin_time } = req.body;
  if (!activity_id || !student_ids || !student_ids.length) {
    return res.status(400).json({ error: '参数缺失' });
  }
  const activity = req.db.prepare('SELECT * FROM activities WHERE id = ?').get(activity_id);
  if (!activity) return res.status(404).json({ error: '活动不存在' });

  let now = new Date();
  let checkinTimeStr;
  if (checkin_time) {
    checkinTimeStr = checkin_time;
  } else {
    checkinTimeStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')
      + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');
  }

  let success = 0, skipped = 0;
  const insertStmt = req.db.prepare(`INSERT INTO checkins (activity_id, student_id, status, checkin_time, points_awarded) VALUES (?, ?, ?, ?, ?)`);
  const updatePoints = req.db.prepare('UPDATE students SET total_points = total_points + ? WHERE id = ?');
  const addRecord = req.db.prepare(`INSERT INTO point_records (student_id, activity_id, points, reason) VALUES (?, ?, ?, ?)`);

  student_ids.forEach(sid => {
    const reg = req.db.prepare(
      "SELECT * FROM registrations WHERE activity_id = ? AND student_id = ? AND status = 'registered'"
    ).get(activity_id, sid);
    if (!reg) { skipped++; return; }
    const existing = req.db.prepare('SELECT * FROM checkins WHERE activity_id = ? AND student_id = ?').get(activity_id, sid);
    if (existing) { skipped++; return; }
    const isLate = late_ids.includes(sid);
    insertStmt.run(activity_id, sid, isLate ? 'late' : 'normal', checkinTimeStr, activity.points);
    if (activity.points > 0) {
      updatePoints.run(activity.points, sid);
      addRecord.run(sid, activity_id, activity.points, `参加活动「${activity.title}」${isLate ? '（迟到）' : ''}`);
    }
    success++;
  });

  res.json({ success, skipped, message: `成功签到${success}人，跳过${skipped}人`, checkin_time: checkinTimeStr });
});

router.put('/:id/mark-late', (req, res) => {
  req.db.prepare("UPDATE checkins SET status = 'late' WHERE id = ?").run(req.params.id);
  res.json({ message: '已标记为迟到' });
});

module.exports = router;
