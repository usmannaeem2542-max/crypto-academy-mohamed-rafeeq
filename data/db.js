const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const os = require('node:os');
const dbPath =
  process.env.DB_PATH ||
  (process.env.VERCEL ? path.join(os.tmpdir(), 'academy.db') : path.join(__dirname, 'academy.db'));
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new DatabaseSync(dbPath);

// Enable WAL mode and foreign keys
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// Create tables if they do not exist
db.exec(`
  CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    priceAed INTEGER NOT NULL,
    createdAt TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    courseId INTEGER NOT NULL,
    title TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 1,
    durationMinutes INTEGER NOT NULL DEFAULT 10,
    videoFile TEXT DEFAULT '',
    isPreview INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student',
    createdAt TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    courseId INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    stripeSessionId TEXT,
    welcomeEmailSentAt TEXT,
    createdAt TEXT DEFAULT (datetime('now')),
    UNIQUE(userId, courseId),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE
  );
`);

// Ensure columns added in Class 3 exist even if tables were created earlier
const lessonCols = db.prepare("PRAGMA table_info(lessons)").all();
if (!lessonCols.some((c) => c.name === 'isPreview')) {
  db.exec('ALTER TABLE lessons ADD COLUMN isPreview INTEGER NOT NULL DEFAULT 0;');
}

const enrollmentCols = db.prepare("PRAGMA table_info(enrollments)").all();
if (!enrollmentCols.some((c) => c.name === 'welcomeEmailSentAt')) {
  db.exec('ALTER TABLE enrollments ADD COLUMN welcomeEmailSentAt TEXT;');
}

module.exports = db;
