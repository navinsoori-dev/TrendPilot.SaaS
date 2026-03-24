const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db, init, PLAN_LIMITS, PLAN_META } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'trendpilot-dev-secret-change-me';

init();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname)));

const authMiddleware = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  const token = header.split(' ')[1];

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, name, email, plan, created_at FROM users WHERE id = ?').get(payload.userId);

    if (!user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    req.user = user;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

const normalizeText = (value) => (typeof value === 'string' ? value.trim() : '');

const generateInsight = (tracker) => {
  const seedText = `${tracker.keyword}:${tracker.platform}:${tracker.region}`;
  const hash = crypto.createHash('sha256').update(seedText).digest('hex');

  const score = 40 + (parseInt(hash.slice(0, 2), 16) % 60);
  const momentum = -12 + (parseInt(hash.slice(2, 4), 16) % 30);
  const urgencyBands = ['Low', 'Medium', 'High'];
  const urgency = urgencyBands[Math.min(2, Math.floor(score / 34))];

  const narrative = score > 75
    ? `Strong acceleration detected for "${tracker.keyword}" on ${tracker.platform}. Double down with campaign variants.`
    : score > 58
      ? `Steady lift for "${tracker.keyword}". Keep testing creatives for ${tracker.region}.`
      : `Signal is soft for "${tracker.keyword}". Consider repositioning or a new content angle.`;

  return {
    trackerId: tracker.id,
    keyword: tracker.keyword,
    platform: tracker.platform,
    region: tracker.region,
    score,
    momentum,
    urgency,
    narrative,
    lastUpdated: new Date().toISOString(),
  };
};

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'TrendPilot API' });
});

app.post('/api/auth/signup', async (req, res) => {
  const name = normalizeText(req.body.name);
  const email = normalizeText(req.body.email).toLowerCase();
  const password = normalizeText(req.body.password);

  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Name, email, and password are required.' });
  }

  if (password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ message: 'Email already registered.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const insert = db.prepare(`
    INSERT INTO users (name, email, password_hash, plan)
    VALUES (?, ?, ?, 'free')
  `);
  const result = insert.run(name, email, passwordHash);

  const token = jwt.sign({ userId: result.lastInsertRowid }, JWT_SECRET, { expiresIn: '7d' });
  const user = db.prepare('SELECT id, name, email, plan, created_at FROM users WHERE id = ?').get(result.lastInsertRowid);

  return res.status(201).json({ token, user, limits: PLAN_LIMITS[user.plan], plans: PLAN_META });
});

app.post('/api/auth/login', async (req, res) => {
  const email = normalizeText(req.body.email).toLowerCase();
  const password = normalizeText(req.body.password);

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) {
    return res.status(401).json({ message: 'Invalid credentials.' });
  }

  const validPassword = await bcrypt.compare(password, user.password_hash);
  if (!validPassword) {
    return res.status(401).json({ message: 'Invalid credentials.' });
  }

  const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });

  return res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      plan: user.plan,
      created_at: user.created_at,
    },
    limits: PLAN_LIMITS[user.plan],
    plans: PLAN_META,
  });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const trackerCount = db.prepare('SELECT COUNT(*) AS count FROM trackers WHERE user_id = ?').get(req.user.id).count;

  res.json({
    user: req.user,
    trackerCount,
    trackerLimit: PLAN_LIMITS[req.user.plan],
    plans: PLAN_META,
  });
});

app.get('/api/plans', (_req, res) => {
  res.json({ plans: PLAN_META });
});

app.post('/api/billing/subscribe', authMiddleware, (req, res) => {
  const plan = normalizeText(req.body.plan).toLowerCase();

  if (!PLAN_META[plan]) {
    return res.status(400).json({ message: 'Invalid plan selected.' });
  }

  db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(plan, req.user.id);

  const updatedUser = db.prepare('SELECT id, name, email, plan, created_at FROM users WHERE id = ?').get(req.user.id);

  return res.json({
    message: `Subscription updated to ${PLAN_META[plan].name}.`,
    user: updatedUser,
    trackerLimit: PLAN_LIMITS[updatedUser.plan],
  });
});

app.get('/api/trackers', authMiddleware, (req, res) => {
  const trackers = db.prepare(`
    SELECT id, keyword, platform, region, sentiment_target, status, created_at
    FROM trackers
    WHERE user_id = ?
    ORDER BY id DESC
  `).all(req.user.id);

  res.json({ trackers });
});

app.post('/api/trackers', authMiddleware, (req, res) => {
  const keyword = normalizeText(req.body.keyword);
  const platform = normalizeText(req.body.platform);
  const region = normalizeText(req.body.region);
  const sentimentTarget = normalizeText(req.body.sentimentTarget);

  if (!keyword || !platform || !region || !sentimentTarget) {
    return res.status(400).json({ message: 'All tracker fields are required.' });
  }

  const trackerCount = db.prepare('SELECT COUNT(*) AS count FROM trackers WHERE user_id = ?').get(req.user.id).count;
  const trackerLimit = PLAN_LIMITS[req.user.plan];

  if (trackerCount >= trackerLimit) {
    return res.status(403).json({
      message: `Your ${PLAN_META[req.user.plan].name} plan supports up to ${trackerLimit} trackers. Upgrade to continue.`,
    });
  }

  const insert = db.prepare(`
    INSERT INTO trackers (user_id, keyword, platform, region, sentiment_target)
    VALUES (?, ?, ?, ?, ?)
  `);
  const result = insert.run(req.user.id, keyword, platform, region, sentimentTarget);

  const tracker = db.prepare(`
    SELECT id, keyword, platform, region, sentiment_target, status, created_at
    FROM trackers
    WHERE id = ?
  `).get(result.lastInsertRowid);

  return res.status(201).json({
    tracker,
    trackerLimit,
  });
});

app.delete('/api/trackers/:id', authMiddleware, (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'Invalid tracker id.' });
  }

  const del = db.prepare('DELETE FROM trackers WHERE id = ? AND user_id = ?').run(id, req.user.id);

  if (del.changes === 0) {
    return res.status(404).json({ message: 'Tracker not found.' });
  }

  return res.json({ message: 'Tracker deleted successfully.' });
});

app.get('/api/insights', authMiddleware, (req, res) => {
  const trackers = db.prepare(`
    SELECT id, keyword, platform, region, sentiment_target
    FROM trackers
    WHERE user_id = ?
    ORDER BY id DESC
  `).all(req.user.id);

  const insights = trackers.map(generateInsight);
  res.json({ insights });
});

app.get('/api/analytics/summary', authMiddleware, (req, res) => {
  const trackers = db.prepare(`
    SELECT id, keyword, platform, region, sentiment_target
    FROM trackers
    WHERE user_id = ?
    ORDER BY id DESC
  `).all(req.user.id);

  const insights = trackers.map(generateInsight);
  const activeTrackers = trackers.length;

  const avgScore = activeTrackers
    ? Math.round(insights.reduce((sum, insight) => sum + insight.score, 0) / activeTrackers)
    : 0;

  const avgMomentum = activeTrackers
    ? Number((insights.reduce((sum, insight) => sum + insight.momentum, 0) / activeTrackers).toFixed(1))
    : 0;

  const highPriority = insights.filter((insight) => insight.urgency === 'High').length;
  const trackerLimit = PLAN_LIMITS[req.user.plan];

  return res.json({
    metrics: {
      activeTrackers,
      trackerLimit,
      avgScore,
      avgMomentum,
      highPriority,
      plan: req.user.plan,
    },
  });
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ message: 'Endpoint not found.' });
  }

  return res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`TrendPilot SaaS running on http://localhost:${PORT}`);
});
