const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  const { activity_id, student_id } = req.query;
  let sql = `SELECT r.*, s.name as student_name, s.student_no, a.title as activity_title
    FROM reviews r
    LEFT JOIN students s ON r.student_id = s.id
    LEFT JOIN activities a ON r.activity_id = a.id WHERE 1=1`;
  const params = [];
  if (activity_id) { sql += ' AND r.activity_id = ?'; params.push(activity_id); }
  if (student_id) { sql += ' AND r.student_id = ?'; params.push(student_id); }
  sql += ' ORDER BY r.created_at DESC';
  const list = req.db.prepare(sql).all(...params);
  res.json(list);
});

router.get('/activity/:id/summary', (req, res) => {
  const summary = req.db.prepare(`
    SELECT
      COUNT(*) as review_count,
      AVG(organization_rating) as avg_org,
      AVG(content_rating) as avg_content,
      AVG(venue_rating) as avg_venue,
      (AVG(organization_rating) + AVG(content_rating) + AVG(venue_rating)) / 3 as avg_total
    FROM reviews WHERE activity_id = ?
  `).get(req.params.id);
  res.json(summary || { review_count: 0, avg_org: 0, avg_content: 0, avg_venue: 0, avg_total: 0 });
});

router.get('/club-ranking', (req, res) => {
  const ranking = req.db.prepare(`
    SELECT c.id, c.name, c.category, COUNT(r.id) as total_reviews,
      AVG((r.organization_rating + r.content_rating + r.venue_rating)/3.0) as avg_rating
    FROM clubs c
    JOIN activities a ON a.club_id = c.id
    LEFT JOIN reviews r ON r.activity_id = a.id
    GROUP BY c.id
    HAVING total_reviews > 0
    ORDER BY avg_rating DESC
  `).all();
  res.json(ranking);
});

router.post('/', (req, res) => {
  const { activity_id, student_id, organization_rating, content_rating, venue_rating, comment } = req.body;

  if (!activity_id || !student_id) return res.status(400).json({ error: '活动ID和学生ID必填' });
  const ratings = [organization_rating, content_rating, venue_rating];
  if (ratings.some(r => r === undefined || r < 1 || r > 5)) {
    return res.status(400).json({ error: '评分为1-5星，三项必填' });
  }

  const activity = req.db.prepare('SELECT * FROM activities WHERE id = ?').get(activity_id);
  if (!activity) return res.status(404).json({ error: '活动不存在' });
  if (activity.status !== 'ended') return res.status(400).json({ error: '活动未结束，暂不可评价' });

  const checkin = req.db.prepare('SELECT * FROM checkins WHERE activity_id = ? AND student_id = ?').get(activity_id, student_id);
  if (!checkin) return res.status(400).json({ error: '未参加该活动，无法评价' });

  try {
    req.db.prepare(`INSERT INTO reviews
      (activity_id, student_id, organization_rating, content_rating, venue_rating, comment)
      VALUES (?, ?, ?, ?, ?, ?)`).run(activity_id, student_id, organization_rating, content_rating, venue_rating, comment || '');
  } catch (e) {
    return res.status(400).json({ error: '已评价过该活动' });
  }

  res.json({ message: '评价成功' });
});

router.get('/low-score-activities', (req, res) => {
  const list = req.db.prepare(`
    SELECT a.id, a.title, a.club_id, c.name as club_name,
      AVG((r.organization_rating + r.content_rating + r.venue_rating)/3.0) as avg_rating,
      COUNT(r.id) as review_count,
      CASE WHEN rr.id IS NOT NULL THEN 1 ELSE 0 END as has_report
    FROM activities a
    JOIN clubs c ON a.club_id = c.id
    JOIN reviews r ON r.activity_id = a.id
    LEFT JOIN retrospective_reports rr ON rr.activity_id = a.id
    GROUP BY a.id
    HAVING avg_rating < 3.0 AND review_count >= 2
    ORDER BY avg_rating ASC
  `).all();
  res.json(list);
});

router.post('/retrospective', (req, res) => {
  const { activity_id, author_id, content } = req.body;
  if (!activity_id || !author_id || !content) return res.status(400).json({ error: '参数缺失' });
  try {
    req.db.prepare(`INSERT INTO retrospective_reports (activity_id, author_id, content) VALUES (?, ?, ?)`)
      .run(activity_id, author_id, content);
    res.json({ message: '复盘报告已提交' });
  } catch (e) {
    req.db.prepare(`UPDATE retrospective_reports SET content = ?, created_at = datetime('now','localtime')
      WHERE activity_id = ?`).run(content, activity_id);
    res.json({ message: '复盘报告已更新' });
  }
});

router.get('/retrospective/:activityId', (req, res) => {
  const report = req.db.prepare(`
    SELECT rr.*, s.name as author_name FROM retrospective_reports rr
    LEFT JOIN students s ON rr.author_id = s.id WHERE rr.activity_id = ?
  `).get(req.params.activityId);
  res.json(report || null);
});

module.exports = router;
