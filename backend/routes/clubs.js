const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  const { category, recruit_status } = req.query;
  let sql = `SELECT c.*, s.name as leader_name, s.phone as leader_phone,
    (SELECT COUNT(*) FROM club_members WHERE club_id = c.id AND status = 'approved') as member_count
    FROM clubs c LEFT JOIN students s ON c.leader_id = s.id WHERE 1=1`;
  const params = [];
  if (category) { sql += ' AND c.category = ?'; params.push(category); }
  if (recruit_status) { sql += ' AND c.recruit_status = ?'; params.push(recruit_status); }
  sql += ' ORDER BY c.id';
  const clubs = req.db.prepare(sql).all(...params);
  res.json(clubs);
});

router.get('/:id', (req, res) => {
  const club = req.db.prepare(`
    SELECT c.*, s.name as leader_name, s.phone as leader_phone, s.major as leader_major,
    (SELECT COUNT(*) FROM club_members WHERE club_id = c.id AND status = 'approved') as member_count
    FROM clubs c LEFT JOIN students s ON c.leader_id = s.id WHERE c.id = ?
  `).get(req.params.id);
  if (!club) return res.status(404).json({ error: '社团不存在' });
  const members = req.db.prepare(`
    SELECT cm.*, s.name, s.student_no, s.major, s.grade, s.phone
    FROM club_members cm JOIN students s ON cm.student_id = s.id
    WHERE cm.club_id = ? ORDER BY cm.role DESC, cm.applied_at
  `).all(req.params.id);
  const activities = req.db.prepare(`
    SELECT * FROM activities WHERE club_id = ? ORDER BY start_time DESC LIMIT 10
  `).all(req.params.id);
  res.json({ ...club, members, activities });
});

router.post('/', (req, res) => {
  const { name, category, description, leader_id, contact, recruit_status = 'open' } = req.body;
  if (!name || !category) return res.status(400).json({ error: '名称和分类必填' });
  const info = req.db.prepare(`INSERT INTO clubs (name, category, description, leader_id, contact, recruit_status)
    VALUES (?, ?, ?, ?, ?, ?)`).run(name, category, description, leader_id || null, contact || '', recruit_status);
  if (leader_id) {
    req.db.prepare(`INSERT INTO club_members (club_id, student_id, role, status, reviewed_at)
      VALUES (?, ?, 'leader', 'approved', datetime('now','localtime'))`).run(info.lastInsertRowid, leader_id);
  }
  res.json({ id: info.lastInsertRowid, message: '创建成功' });
});

router.put('/:id', (req, res) => {
  const fields = ['name', 'category', 'description', 'leader_id', 'contact', 'recruit_status'];
  const sets = []; const params = [];
  fields.forEach(f => {
    if (req.body[f] !== undefined) { sets.push(`${f} = ?`); params.push(req.body[f]); }
  });
  if (!sets.length) return res.status(400).json({ error: '没有需要更新的字段' });
  params.push(req.params.id);
  req.db.prepare(`UPDATE clubs SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  res.json({ message: '更新成功' });
});

router.delete('/:id', (req, res) => {
  req.db.prepare('DELETE FROM clubs WHERE id = ?').run(req.params.id);
  res.json({ message: '删除成功' });
});

router.post('/:id/members/apply', (req, res) => {
  const { student_id } = req.body;
  if (!student_id) return res.status(400).json({ error: '学生ID必填' });
  const club = req.db.prepare('SELECT recruit_status FROM clubs WHERE id = ?').get(req.params.id);
  if (!club) return res.status(404).json({ error: '社团不存在' });
  if (club.recruit_status !== 'open') return res.status(400).json({ error: '该社团当前未开放招新' });
  try {
    req.db.prepare(`INSERT INTO club_members (club_id, student_id, role, status) VALUES (?, ?, 'member', 'pending')`)
      .run(req.params.id, student_id);
    res.json({ message: '申请已提交，等待审核' });
  } catch (e) {
    res.status(400).json({ error: '已提交过申请' });
  }
});

router.post('/:id/members/:memberId/review', (req, res) => {
  const { status } = req.body;
  if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ error: '状态非法' });
  req.db.prepare(`UPDATE club_members SET status = ?, reviewed_at = datetime('now','localtime')
    WHERE id = ? AND club_id = ?`).run(status, req.params.memberId, req.params.id);
  res.json({ message: '审核完成' });
});

module.exports = router;
