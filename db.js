const path = require('path');
const Database = require('better-sqlite3');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'trendpilot.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const init = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'free',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trackers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      keyword TEXT NOT NULL,
      platform TEXT NOT NULL,
      region TEXT NOT NULL,
      sentiment_target TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_trackers_user_id ON trackers(user_id);
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
  `);
};

const PLAN_LIMITS = {
  free: 5,
  pro: 50,
  enterprise: 500,
};

const PLAN_META = {
  free: {
    name: 'Free',
    price: 0,
    description: 'For solo founders validating product-market fit.',
    features: ['Up to 5 trackers', 'Daily AI insights', 'Email support'],
  },
  pro: {
    name: 'Pro',
    price: 49,
    description: 'For growth teams that need deeper market signals.',
    features: ['Up to 50 trackers', 'Hourly AI insights', 'Priority support'],
  },
  enterprise: {
    name: 'Enterprise',
    price: 199,
    description: 'For brands running multi-market intelligence ops.',
    features: ['Up to 500 trackers', 'Real-time alerts', 'Dedicated success manager'],
  },
};

module.exports = {
  db,
  init,
  PLAN_LIMITS,
  PLAN_META,
};
