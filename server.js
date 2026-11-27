const fs = require('node:fs');
const path = require('node:path');

// Load .env with process.loadEnvFile() only if .env exists
const envFilePath = path.join(__dirname, '.env');
if (fs.existsSync(envFilePath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envFilePath);
}

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const courseService = require('./services/courseService');
const assistantService = require('./services/assistantService');
const { router: coursesRouter, initialCourses, enrichCourseIcon } = require('./routes/courses');
const authRouter = require('./routes/auth');
const adminRouter = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

// Seed courses & lessons if empty, and seed Admin user from .env
function initializeDatabase() {
  courseService.seedCoursesIfEmpty(initialCourses, 'sample-preview.mp4');

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@cryptoacademy.local';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@Rafeeq2026';
  if (adminPassword) {
    const passwordHash = bcrypt.hashSync(adminPassword, 10);
    courseService.seedAdminUser({
      name: 'Mohamed Rafeeq (Admin)',
      email: adminEmail,
      passwordHash
    });
  }

  // Seed a ready-to-use Demo Student account if not present
  const demoStudentEmail = 'student@cryptoacademy.local';
  if (!courseService.getUserByEmail(demoStudentEmail)) {
    const studentHash = bcrypt.hashSync('Student@2026', 10);
    courseService.createUser({
      name: 'Demo Student',
      email: demoStudentEmail,
      passwordHash: studentHash,
      role: 'student'
    });
  }
}

initializeDatabase();

// View engine & static assets
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Block any direct static requests to /uploads
app.use('/uploads', (req, res) => {
  res.status(403).send('403 Forbidden: Direct access to uploads is not permitted.');
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'fallback-crypto-academy-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7 // 7 days
    }
  })
);

// Share user & metadata with all EJS views
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.currentPath = req.path;
  res.locals.academyName = 'Crypto Academy';
  res.locals.instructorName = 'Mohamed Rafeeq';
  next();
});

// Landing page
app.get('/', (req, res) => {
  const courses = courseService.getCourses().map(enrichCourseIcon);
  res.render('index', {
    title: 'Crypto Academy by Mohamed Rafeeq · Learn Crypto the Safe Way, Step by Step',
    courses
  });
});

// Legal pages (Class 1 · P3)
app.get('/terms', (req, res) => {
  res.render('terms', {
    title: 'Terms of Use · Crypto Academy by Mohamed Rafeeq'
  });
});

app.get('/privacy', (req, res) => {
  res.render('privacy', {
    title: 'Privacy Policy · Crypto Academy by Mohamed Rafeeq'
  });
});

app.get('/refund-policy', (req, res) => {
  res.render('refund-policy', {
    title: 'Refund Policy · Crypto Academy by Mohamed Rafeeq'
  });
});

// AI Assistant endpoint (Class 4 · P2)
app.post('/api/chat', async (req, res) => {
  try {
    const { message, messages } = req.body || {};
    let chatHistory = [];
    if (Array.isArray(messages) && messages.length > 0) {
      chatHistory = messages;
    } else if (typeof message === 'string' && message.trim()) {
      chatHistory = [{ role: 'user', content: message.trim() }];
    } else {
      return res.status(400).json({ error: 'Please enter a message.' });
    }

    const reply = await assistantService.chatWithAssistant(chatHistory);
    return res.json({ reply });
  } catch (err) {
    console.error('[POST /api/chat Error]:', err.message);
    return res.status(500).json({
      reply:
        'Sorry, Ask Academy is temporarily unavailable. Please email support@cryptoacademy.com.\n\n— Crypto Academy, powered by London International · lisrc.ae'
    });
  }
});

// Mount Routers
app.use('/', authRouter);
app.use('/', coursesRouter);
app.use('/admin', adminRouter);

// 404 Handler
app.use((req, res) => {
  res.status(404).render('404', {
    title: 'Page Not Found · Crypto Academy',
    message: 'The page you requested could not be found.'
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Crypto Academy by Mohamed Rafeeq running on http://localhost:${PORT}`);
  });
}

module.exports = app;
