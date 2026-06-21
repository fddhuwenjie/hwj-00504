const express = require('express');
const router = express.Router();

router.post('/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: '用户名和密码必填' });
  const admin = req.db.prepare('SELECT * FROM admins WHERE username = ? AND password = ?').get(username, password);
  if (!admin) return res.status(401).json({ error: '用户名或密码错误' });
  res.json({ success: true, user: { id: admin.id, username: admin.username, name: admin.name, role: 'admin' } });
});

router.post('/student/login', (req, res) => {
  const { student_no, phone } = req.body;
  if (!student_no) return res.status(400).json({ error: '学号必填' });
  let sql = 'SELECT * FROM students WHERE student_no = ?';
  const params = [student_no];
  if (phone) { sql += ' AND phone = ?'; params.push(phone); }
  const student = req.db.prepare(sql).get(...params);
  if (!student) return res.status(401).json({ error: '学生不存在或信息错误（可用任意学号+不用密码登录演示）' });
  res.json({ success: true, user: { ...student, role: 'student' } });
});

router.get('/venues', (req, res) => {
  const venues = req.db.prepare('SELECT * FROM venues ORDER BY id').all();
  res.json(venues);
});

module.exports = router;
