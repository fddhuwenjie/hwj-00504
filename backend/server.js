const express = require('express');
const cors = require('cors');
const path = require('path');
const Database = require('better-sqlite3');

const clubRoutes = require('./routes/clubs');
const activityRoutes = require('./routes/activities');
const registrationRoutes = require('./routes/registrations');
const checkinRoutes = require('./routes/checkins');
const reviewRoutes = require('./routes/reviews');
const statsRoutes = require('./routes/stats');
const studentRoutes = require('./routes/students');
const authRoutes = require('./routes/auth');

const app = express();
const PORT = 8504;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const dbPath = path.join(__dirname, 'data', 'campus_club.db');
const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

app.use((req, res, next) => {
  req.db = db;
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: '校园社团活动API服务正常' });
});

app.use('/api/clubs', clubRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/checkins', checkinRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/auth', authRoutes);

app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`后端服务启动成功: http://localhost:${PORT}`);
  console.log(`API文档前缀: /api/*`);
});
