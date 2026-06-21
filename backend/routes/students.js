const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  const { keyword, major, grade } = req.query;
  let sql = `SELECT s.*,
    (SELECT COUNT(*) FROM registrations WHERE student_id = s.id AND status = 'registered') as reg_count,
    (SELECT COUNT(*) FROM checkins WHERE student_id = s.id) as checkin_count
    FROM students s WHERE 1=1`;
  const params = [];
  if (keyword) {
    sql += ' AND (s.name LIKE ? OR s.student_no LIKE ? OR s.major LIKE ?)';
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (major) { sql += ' AND s.major = ?'; params.push(major); }
  if (grade) { sql += ' AND s.grade = ?'; params.push(grade); }
  sql += ' ORDER BY s.total_points DESC, s.id';
  const list = req.db.prepare(sql).all(...params);
  res.json(list);
});

router.get('/:id', (req, res) => {
  const student = req.db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!student) return res.status(404).json({ error: '学生不存在' });

  const myActivities = req.db.prepare(`
    SELECT r.*, a.title, a.start_time, a.end_time, a.location, a.points, c.name as club_name,
      (SELECT status FROM checkins WHERE activity_id = r.activity_id AND student_id = r.student_id) as checkin_status
    FROM registrations r
    LEFT JOIN activities a ON r.activity_id = a.id
    LEFT JOIN clubs c ON a.club_id = c.id
    WHERE r.student_id = ? ORDER BY a.start_time DESC
  `).all(req.params.id);

  const pointRecords = req.db.prepare(`
    SELECT pr.*, a.title as activity_title
    FROM point_records pr LEFT JOIN activities a ON pr.activity_id = a.id
    WHERE pr.student_id = ? ORDER BY pr.created_at DESC LIMIT 50
  `).all(req.params.id);

  const clubs = req.db.prepare(`
    SELECT cm.*, c.name, c.category, c.contact
    FROM club_members cm JOIN clubs c ON cm.club_id = c.id
    WHERE cm.student_id = ?
  `).all(req.params.id);

  const reviews = req.db.prepare(`
    SELECT r.*, a.title as activity_title
    FROM reviews r LEFT JOIN activities a ON r.activity_id = a.id
    WHERE r.student_id = ? ORDER BY r.created_at DESC
  `).all(req.params.id);

  const notifications = req.db.prepare(`
    SELECT * FROM notifications WHERE student_id = ? ORDER BY created_at DESC LIMIT 30
  `).all(req.params.id);

  res.json({ ...student, activities: myActivities, point_records: pointRecords, clubs, reviews, notifications });
});

router.put('/:id', (req, res) => {
  const fields = ['name', 'gender', 'major', 'grade', 'phone', 'email'];
  const sets = []; const params = [];
  fields.forEach(f => {
    if (req.body[f] !== undefined) { sets.push(`${f} = ?`); params.push(req.body[f]); }
  });
  if (!sets.length) return res.status(400).json({ error: '没有需要更新的字段' });
  params.push(req.params.id);
  req.db.prepare(`UPDATE students SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  res.json({ message: '更新成功' });
});

router.post('/', (req, res) => {
  const { student_no, name, gender, major, grade, phone, email } = req.body;
  if (!student_no || !name) return res.status(400).json({ error: '学号和姓名必填' });
  try {
    const info = req.db.prepare(`INSERT INTO students (student_no, name, gender, major, grade, phone, email)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(student_no, name, gender || '', major || '', grade || '', phone || '', email || '');
    res.json({ id: info.lastInsertRowid, message: '创建成功' });
  } catch (e) {
    res.status(400).json({ error: '学号已存在' });
  }
});

router.post('/:id/notifications/read-all', (req, res) => {
  req.db.prepare('UPDATE notifications SET is_read = 1 WHERE student_id = ? AND is_read = 0').run(req.params.id);
  res.json({ message: '已全部标记已读' });
});

router.post('/notifications/:id/read', (req, res) => {
  req.db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(req.params.id);
  res.json({ message: '已读' });
});

module.exports = router;
