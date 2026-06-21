const express = require('express');
const router = express.Router();

router.get('/overview', (req, res) => {
  const data = req.db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM clubs) as club_count,
      (SELECT COUNT(*) FROM students) as student_count,
      (SELECT COUNT(*) FROM activities) as activity_count,
      (SELECT COUNT(*) FROM registrations WHERE status = 'registered') as registration_count,
      (SELECT COUNT(*) FROM checkins) as checkin_count,
      (SELECT COUNT(*) FROM reviews) as review_count,
      (SELECT SUM(points) FROM point_records) as total_points_issued
  `).get();
  res.json(data);
});

router.get('/activity-trend', (req, res) => {
  const { days = 30 } = req.query;
  const trend = req.db.prepare(`
    WITH RECURSIVE dates(date) AS (
      SELECT date('now', 'localtime', '-' || ? || ' days')
      UNION ALL SELECT date(date, '+1 day') FROM dates WHERE date < date('now', 'localtime')
    )
    SELECT d.date as date,
      (SELECT COUNT(*) FROM activities a WHERE date(a.created_at) = d.date) as new_activities,
      (SELECT COUNT(*) FROM activities a WHERE date(a.start_time) = d.date) as held_activities,
      (SELECT COUNT(*) FROM registrations r WHERE date(r.registered_at) = d.date) as new_registrations
    FROM dates d ORDER BY d.date
  `).all(days);
  res.json(trend);
});

router.get('/conversion-rate', (req, res) => {
  const data = req.db.prepare(`
    SELECT a.id, a.title, c.name as club_name,
      a.max_participants,
      COUNT(DISTINCT r.id) FILTER (WHERE r.status IN ('registered','waitlist')) as total_signups,
      COUNT(DISTINCT r.id) FILTER (WHERE r.status = 'registered') as valid_registrations,
      COUNT(DISTINCT ch.id) as actual_checkins,
      CASE WHEN COUNT(DISTINCT r.id) FILTER (WHERE r.status IN ('registered','waitlist')) > 0
        THEN ROUND(COUNT(DISTINCT r.id) FILTER (WHERE r.status = 'registered') * 100.0 /
             COUNT(DISTINCT r.id) FILTER (WHERE r.status IN ('registered','waitlist')), 1) ELSE 0 END as registration_rate,
      CASE WHEN COUNT(DISTINCT r.id) FILTER (WHERE r.status = 'registered') > 0
        THEN ROUND(COUNT(DISTINCT ch.id) * 100.0 /
             COUNT(DISTINCT r.id) FILTER (WHERE r.status = 'registered'), 1) ELSE 0 END as checkin_rate
    FROM activities a
    LEFT JOIN registrations r ON r.activity_id = a.id
    LEFT JOIN checkins ch ON ch.activity_id = a.id AND ch.student_id = r.student_id
    LEFT JOIN clubs c ON a.club_id = c.id
    GROUP BY a.id ORDER BY a.start_time DESC LIMIT 20
  `).all();
  res.json(data);
});

router.get('/hot-clubs', (req, res) => {
  const list = req.db.prepare(`
    SELECT c.id, c.name, c.category,
      COUNT(DISTINCT cm.id) as member_count,
      COUNT(DISTINCT a.id) as activity_count,
      COUNT(DISTINCT r.id) as total_registrations
    FROM clubs c
    LEFT JOIN club_members cm ON cm.club_id = c.id AND cm.status = 'approved'
    LEFT JOIN activities a ON a.club_id = c.id
    LEFT JOIN registrations r ON r.activity_id = a.id AND r.status = 'registered'
    GROUP BY c.id ORDER BY total_registrations DESC, activity_count DESC LIMIT 10
  `).all();
  res.json(list);
});

router.get('/student-ranking', (req, res) => {
  const list = req.db.prepare(`
    SELECT s.id, s.name, s.student_no, s.major, s.grade,
      s.total_points,
      COUNT(DISTINCT ch.id) as participated_activities,
      COUNT(DISTINCT r.id) as registration_count,
      COUNT(DISTINCT rv.id) as review_count
    FROM students s
    LEFT JOIN checkins ch ON ch.student_id = s.id
    LEFT JOIN registrations r ON r.student_id = s.id AND r.status = 'registered'
    LEFT JOIN reviews rv ON rv.student_id = s.id
    GROUP BY s.id ORDER BY s.total_points DESC, participated_activities DESC LIMIT 20
  `).all();
  res.json(list);
});

router.get('/venue-heatmap', (req, res) => {
  const heatmap = req.db.prepare(`
    SELECT v.id, v.name, v.location, v.capacity,
      COUNT(a.id) as usage_count,
      SUM(CASE WHEN strftime('%w', a.start_time) = '1' THEN 1 ELSE 0 END) as mon,
      SUM(CASE WHEN strftime('%w', a.start_time) = '2' THEN 1 ELSE 0 END) as tue,
      SUM(CASE WHEN strftime('%w', a.start_time) = '3' THEN 1 ELSE 0 END) as wed,
      SUM(CASE WHEN strftime('%w', a.start_time) = '4' THEN 1 ELSE 0 END) as thu,
      SUM(CASE WHEN strftime('%w', a.start_time) = '5' THEN 1 ELSE 0 END) as fri,
      SUM(CASE WHEN strftime('%w', a.start_time) = '6' THEN 1 ELSE 0 END) as sat,
      SUM(CASE WHEN strftime('%w', a.start_time) = '0' THEN 1 ELSE 0 END) as sun,
      SUM(CASE WHEN CAST(strftime('%H', a.start_time) AS INTEGER) BETWEEN 8 AND 11 THEN 1 ELSE 0 END) as morning,
      SUM(CASE WHEN CAST(strftime('%H', a.start_time) AS INTEGER) BETWEEN 12 AND 14 THEN 1 ELSE 0 END) as noon,
      SUM(CASE WHEN CAST(strftime('%H', a.start_time) AS INTEGER) BETWEEN 15 AND 18 THEN 1 ELSE 0 END) as afternoon,
      SUM(CASE WHEN CAST(strftime('%H', a.start_time) AS INTEGER) >= 19 THEN 1 ELSE 0 END) as evening
    FROM venues v LEFT JOIN activities a ON a.venue_id = v.id
    GROUP BY v.id ORDER BY usage_count DESC
  `).all();
  res.json(heatmap);
});

router.get('/category-distribution', (req, res) => {
  const data = req.db.prepare(`
    SELECT c.category,
      COUNT(DISTINCT c.id) as club_count,
      COUNT(DISTINCT a.id) as activity_count
    FROM clubs c LEFT JOIN activities a ON a.club_id = c.id
    GROUP BY c.category ORDER BY activity_count DESC
  `).all();
  res.json(data);
});

module.exports = router;
