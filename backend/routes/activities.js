const express = require('express');
const router = express.Router();
const crypto = require('crypto');

function generateToken() {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}

function computeActivityStatus(activity) {
  if (!activity) return activity;
  if (activity.status === 'cancelled') {
    return { ...activity, display_status: 'cancelled', display_status_text: '已取消' };
  }
  const now = new Date();
  const deadline = new Date(activity.registration_deadline);
  const startTime = new Date(activity.start_time);
  const endTime = new Date(activity.end_time);

  let displayStatus, displayStatusText;
  if (now > endTime) {
    displayStatus = 'ended';
    displayStatusText = '已结束';
  } else if (now >= startTime) {
    displayStatus = 'ongoing';
    displayStatusText = '进行中';
  } else if (now > deadline) {
    displayStatus = 'registration_closed';
    displayStatusText = '报名已截止';
  } else {
    displayStatus = 'registration_open';
    displayStatusText = '报名中';
  }
  return { ...activity, display_status: displayStatus, display_status_text: displayStatusText };
}

function computeActivitiesStatusList(activities) {
  return activities.map(a => computeActivityStatus(a));
}

function filterByDisplayStatus(activities, status) {
  if (!status) return activities;
  const statusMap = {
    'published': ['registration_open'],
    'registration_open': ['registration_open'],
    'registration_closed': ['registration_closed'],
    'ongoing': ['ongoing'],
    'ended': ['ended'],
    'cancelled': ['cancelled']
  };
  const targetStatuses = statusMap[status] || [status];
  return activities.filter(a => targetStatuses.includes(a.display_status));
}

router.get('/', (req, res) => {
  const { club_id, status, activity_type, keyword } = req.query;
  let sql = `SELECT a.*, c.name as club_name, c.category as club_category, v.capacity as venue_capacity,
    (SELECT COUNT(*) FROM registrations WHERE activity_id = a.id AND status = 'registered') as registered_count,
    (SELECT COUNT(*) FROM registrations WHERE activity_id = a.id AND status = 'waitlist') as waitlist_count
    FROM activities a LEFT JOIN clubs c ON a.club_id = c.id LEFT JOIN venues v ON a.venue_id = v.id WHERE 1=1`;
  const params = [];
  if (club_id) { sql += ' AND a.club_id = ?'; params.push(club_id); }
  if (activity_type) { sql += ' AND a.activity_type = ?'; params.push(activity_type); }
  if (keyword) { sql += ' AND (a.title LIKE ? OR a.details LIKE ?)'; params.push(`%${keyword}%`, `%${keyword}%`); }
  sql += ' ORDER BY a.start_time DESC';
  let activities = req.db.prepare(sql).all(...params);
  activities = computeActivitiesStatusList(activities);
  activities = filterByDisplayStatus(activities, status);
  res.json(activities);
});

router.get('/:id', (req, res) => {
  let activity = req.db.prepare(`
    SELECT a.*, c.name as club_name, c.category as club_category, s.name as leader_name,
      v.capacity as venue_capacity,
      (SELECT COUNT(*) FROM registrations WHERE activity_id = a.id AND status = 'registered') as registered_count,
      (SELECT COUNT(*) FROM registrations WHERE activity_id = a.id AND status = 'waitlist') as waitlist_count
    FROM activities a
    LEFT JOIN clubs c ON a.club_id = c.id
    LEFT JOIN students s ON c.leader_id = s.id
    LEFT JOIN venues v ON a.venue_id = v.id
    WHERE a.id = ?
  `).get(req.params.id);
  if (!activity) return res.status(404).json({ error: '活动不存在' });
  activity = computeActivityStatus(activity);
  res.json(activity);
});

router.post('/', (req, res) => {
  const {
    club_id, title, location, venue_id, start_time, end_time,
    max_participants, registration_deadline, activity_type,
    points = 0, poster_url, details
  } = req.body;

  if (!club_id || !title || !start_time || !end_time || !max_participants || !registration_deadline) {
    return res.status(400).json({ error: '必填字段缺失' });
  }

  const warnings = [];

  if (venue_id) {
    const venue = req.db.prepare('SELECT capacity FROM venues WHERE id = ?').get(venue_id);
    if (venue && max_participants > venue.capacity) {
      warnings.push(`人数上限(${max_participants})超过场地容量(${venue.capacity})`);
    }
  }

  const conflicts = req.db.prepare(`
    SELECT id, title, start_time, end_time FROM activities
    WHERE venue_id = ? AND id != ? AND status != 'cancelled'
    AND ((start_time < ? AND end_time > ?) OR (start_time < ? AND end_time > ?) OR (start_time >= ? AND end_time <= ?))
  `).all(venue_id || 0, 0, end_time, start_time, end_time, start_time, start_time, end_time);
  if (conflicts.length) {
    warnings.push(`时间冲突：与活动「${conflicts[0].title}」(${conflicts[0].start_time} ~ ${conflicts[0].end_time})`);
  }

  const token = generateToken();
  const info = req.db.prepare(`INSERT INTO activities
    (club_id, title, location, venue_id, start_time, end_time, max_participants,
     registration_deadline, activity_type, points, poster_url, details, status, checkin_token)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`
  ).run(club_id, title, location || '', venue_id || null, start_time, end_time,
    max_participants, registration_deadline, activity_type || '',
    points, poster_url || '', details || '', token);

  res.json({ id: info.lastInsertRowid, message: '发布成功', warnings, checkin_token: token });
});

router.put('/:id', (req, res) => {
  const fields = ['title', 'location', 'venue_id', 'start_time', 'end_time',
    'max_participants', 'registration_deadline', 'activity_type',
    'points', 'poster_url', 'details', 'status'];
  const sets = []; const params = [];
  fields.forEach(f => {
    if (req.body[f] !== undefined) { sets.push(`${f} = ?`); params.push(req.body[f]); }
  });
  if (!sets.length) return res.status(400).json({ error: '没有需要更新的字段' });
  params.push(req.params.id);
  req.db.prepare(`UPDATE activities SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  res.json({ message: '更新成功' });
});

router.delete('/:id', (req, res) => {
  req.db.prepare('UPDATE activities SET status = ? WHERE id = ?').run('cancelled', req.params.id);
  res.json({ message: '活动已取消' });
});

router.post('/:id/generate-token', (req, res) => {
  const token = generateToken();
  req.db.prepare('UPDATE activities SET checkin_token = ? WHERE id = ?').run(token, req.params.id);
  res.json({ checkin_token: token, message: '签到码已生成' });
});

module.exports = router;
