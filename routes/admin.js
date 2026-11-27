const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const courseService = require('../services/courseService');

const router = express.Router();

const os = require('node:os');
const videoDir =
  process.env.VIDEO_DIR ||
  (process.env.VERCEL ? path.join(os.tmpdir(), 'uploads', 'videos') : path.join(__dirname, '..', 'uploads', 'videos'));
if (!fs.existsSync(videoDir)) {
  fs.mkdirSync(videoDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, videoDir);
  },
  filename: (req, file, cb) => {
    const randomId = crypto.randomBytes(12).toString('hex');
    cb(null, `lesson_${Date.now()}_${randomId}.mp4`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 500 * 1024 * 1024 // 500 MB max video size
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isMp4 = ext === '.mp4' || file.mimetype === 'video/mp4';
    if (!isMp4) {
      return cb(new Error('Only .mp4 video files are allowed.'));
    }
    cb(null, true);
  }
});

// Middleware: only allow "admin" role for /admin and /admin/* (normal student gets 403)
function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.status(403).render('403', {
      title: '403 Forbidden · Admin Access Required',
      message: 'Access denied. Only administrators may open the Crypto Academy Admin Dashboard.'
    });
  }
  next();
}

router.use(requireAdmin);

// GET /admin — Main Admin Dashboard
router.get('/', (req, res) => {
  const courses = courseService.getCourses().map((c) => ({
    ...c,
    lessons: courseService.getLessonsByCourse(c.id)
  }));
  const studentsEnrollments = courseService.getAllStudentsAndEnrollments();
  const stats = courseService.getAdminStats();

  res.render('admin', {
    title: 'Admin Dashboard · Crypto Academy by Mohamed Rafeeq',
    courses,
    studentsEnrollments,
    stats,
    flash: req.query.msg || null,
    error: req.query.err || null
  });
});

// POST /admin/courses — Create a new course
router.post('/courses', (req, res) => {
  try {
    const { title, slug, description, priceAed } = req.body;
    if (!title || !slug || !description || !priceAed) {
      return res.redirect('/admin?err=' + encodeURIComponent('All course fields are required.'));
    }
    const cleanSlug = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-');
    courseService.createCourse({
      title,
      slug: cleanSlug,
      description,
      priceAed: Number(priceAed)
    });
    return res.redirect('/admin?msg=' + encodeURIComponent(`Course "${title}" created successfully.`));
  } catch (err) {
    return res.redirect('/admin?err=' + encodeURIComponent(err.message));
  }
});

// POST /admin/courses/:id/edit — Edit an existing course
router.post('/courses/:id/edit', (req, res) => {
  try {
    const { title, slug, description, priceAed } = req.body;
    const cleanSlug = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-');
    courseService.updateCourse(req.params.id, {
      title,
      slug: cleanSlug,
      description,
      priceAed: Number(priceAed)
    });
    return res.redirect('/admin?msg=' + encodeURIComponent(`Course "${title}" updated.`));
  } catch (err) {
    return res.redirect('/admin?err=' + encodeURIComponent(err.message));
  }
});

// POST /admin/lessons — Add lesson with optional MP4 video upload
router.post('/lessons', (req, res) => {
  upload.single('video')(req, res, (err) => {
    if (err) {
      return res.redirect('/admin?err=' + encodeURIComponent(err.message));
    }
    try {
      const { courseId, title, position, durationMinutes, isPreview } = req.body;
      if (!courseId || !title) {
        return res.redirect('/admin?err=' + encodeURIComponent('Course and lesson title are required.'));
      }
      const videoFile = req.file ? req.file.filename : 'sample-preview.mp4';
      courseService.createLesson({
        courseId: Number(courseId),
        title,
        position: Number(position) || 1,
        durationMinutes: Number(durationMinutes) || 10,
        videoFile,
        isPreview: isPreview === '1' || isPreview === 'on' ? 1 : 0
      });
      return res.redirect('/admin?msg=' + encodeURIComponent(`Lesson "${title}" added successfully.`));
    } catch (e) {
      return res.redirect('/admin?err=' + encodeURIComponent(e.message));
    }
  });
});

// POST /admin/lessons/:id/reorder — Reorder lesson (up / down)
router.post('/lessons/:id/reorder', (req, res) => {
  try {
    const direction = req.body.direction === 'up' ? 'up' : 'down';
    courseService.reorderLesson(req.params.id, direction);
    return res.redirect('/admin?msg=' + encodeURIComponent('Lesson order updated.'));
  } catch (err) {
    return res.redirect('/admin?err=' + encodeURIComponent(err.message));
  }
});

// POST /admin/lessons/:id/delete — Delete lesson
router.post('/lessons/:id/delete', (req, res) => {
  try {
    courseService.deleteLesson(req.params.id);
    return res.redirect('/admin?msg=' + encodeURIComponent('Lesson deleted.'));
  } catch (err) {
    return res.redirect('/admin?err=' + encodeURIComponent(err.message));
  }
});

module.exports = router;
