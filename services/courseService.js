const db = require('../data/db');

// Prepared Statements — Courses
const stmtGetCourses = db.prepare(`
  SELECT c.*,
         (SELECT COUNT(*) FROM lessons l WHERE l.courseId = c.id) AS lessonCount,
         (SELECT COALESCE(SUM(l.durationMinutes), 0) FROM lessons l WHERE l.courseId = c.id) AS totalMinutes
  FROM courses c
  ORDER BY c.id ASC
`);

const stmtGetCourseBySlug = db.prepare(`
  SELECT c.*,
         (SELECT COUNT(*) FROM lessons l WHERE l.courseId = c.id) AS lessonCount,
         (SELECT COALESCE(SUM(l.durationMinutes), 0) FROM lessons l WHERE l.courseId = c.id) AS totalMinutes
  FROM courses c
  WHERE c.slug = ?
`);

const stmtGetCourseById = db.prepare(`
  SELECT c.*,
         (SELECT COUNT(*) FROM lessons l WHERE l.courseId = c.id) AS lessonCount,
         (SELECT COALESCE(SUM(l.durationMinutes), 0) FROM lessons l WHERE l.courseId = c.id) AS totalMinutes
  FROM courses c
  WHERE c.id = ?
`);

const stmtInsertCourse = db.prepare(`
  INSERT INTO courses (slug, title, description, priceAed)
  VALUES (?, ?, ?, ?)
`);

const stmtUpdateCourse = db.prepare(`
  UPDATE courses
  SET title = ?, slug = ?, description = ?, priceAed = ?
  WHERE id = ?
`);

// Prepared Statements — Lessons
const stmtGetLessonsByCourse = db.prepare(`
  SELECT * FROM lessons
  WHERE courseId = ?
  ORDER BY position ASC, id ASC
`);

const stmtGetLesson = db.prepare(`
  SELECT l.*, c.title AS courseTitle, c.slug AS courseSlug, c.priceAed AS coursePriceAed
  FROM lessons l
  JOIN courses c ON c.id = l.courseId
  WHERE l.id = ?
`);

const stmtInsertLesson = db.prepare(`
  INSERT INTO lessons (courseId, title, position, durationMinutes, videoFile, isPreview)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const stmtUpdateLessonPosition = db.prepare(`
  UPDATE lessons SET position = ? WHERE id = ?
`);

const stmtDeleteLesson = db.prepare(`
  DELETE FROM lessons WHERE id = ?
`);

// Prepared Statements — Users
const stmtGetUserByEmail = db.prepare(`
  SELECT * FROM users WHERE LOWER(email) = LOWER(?)
`);

const stmtGetUserById = db.prepare(`
  SELECT id, name, email, role, createdAt FROM users WHERE id = ?
`);

const stmtInsertUser = db.prepare(`
  INSERT INTO users (name, email, passwordHash, role)
  VALUES (?, ?, ?, ?)
`);

const stmtUpdateUserPasswordAndRole = db.prepare(`
  UPDATE users SET passwordHash = ?, role = ? WHERE id = ?
`);

// Prepared Statements — Enrollments
const stmtGetEnrollment = db.prepare(`
  SELECT * FROM enrollments WHERE userId = ? AND courseId = ?
`);

const stmtGetEnrollmentById = db.prepare(`
  SELECT e.*,
         u.name AS userName,
         u.email AS userEmail,
         c.title AS courseTitle,
         c.slug AS courseSlug,
         c.priceAed AS coursePriceAed
  FROM enrollments e
  JOIN users u ON u.id = e.userId
  JOIN courses c ON c.id = e.courseId
  WHERE e.id = ?
`);

const stmtGetEnrollmentBySessionId = db.prepare(`
  SELECT e.*,
         u.name AS userName,
         u.email AS userEmail,
         c.title AS courseTitle,
         c.slug AS courseSlug,
         c.priceAed AS coursePriceAed
  FROM enrollments e
  JOIN users u ON u.id = e.userId
  JOIN courses c ON c.id = e.courseId
  WHERE e.stripeSessionId = ?
`);

const stmtInsertEnrollment = db.prepare(`
  INSERT INTO enrollments (userId, courseId, status, stripeSessionId)
  VALUES (?, ?, 'Pending', ?)
  ON CONFLICT(userId, courseId) DO UPDATE SET
    stripeSessionId = excluded.stripeSessionId
`);

const stmtUpdateEnrollmentStatus = db.prepare(`
  UPDATE enrollments SET status = ? WHERE id = ?
`);

const stmtUpdateEnrollmentSession = db.prepare(`
  UPDATE enrollments SET stripeSessionId = ? WHERE id = ?
`);

const stmtMarkWelcomeEmailSent = db.prepare(`
  UPDATE enrollments SET welcomeEmailSentAt = datetime('now') WHERE id = ?
`);

const stmtGetEnrollmentsByUser = db.prepare(`
  SELECT e.*,
         c.title AS courseTitle,
         c.slug AS courseSlug,
         c.description AS courseDescription,
         c.priceAed AS coursePriceAed,
         (SELECT COUNT(*) FROM lessons l WHERE l.courseId = c.id) AS lessonCount,
         (SELECT l.id FROM lessons l WHERE l.courseId = c.id ORDER BY l.position ASC, l.id ASC LIMIT 1) AS firstLessonId
  FROM enrollments e
  JOIN courses c ON c.id = e.courseId
  WHERE e.userId = ?
  ORDER BY e.createdAt DESC
`);

// Admin Queries
const stmtGetAllStudentsEnrollments = db.prepare(`
  SELECT u.id AS userId,
         u.name AS studentName,
         u.email AS studentEmail,
         u.createdAt AS userCreatedAt,
         c.title AS courseTitle,
         c.slug AS courseSlug,
         c.priceAed AS priceAed,
         e.id AS enrollmentId,
         e.status AS enrollmentStatus,
         e.createdAt AS enrolledAt
  FROM users u
  LEFT JOIN enrollments e ON e.userId = u.id
  LEFT JOIN courses c ON c.id = e.courseId
  WHERE u.role != 'admin' OR e.id IS NOT NULL
  ORDER BY COALESCE(e.createdAt, u.createdAt) DESC
`);

const stmtGetPaidStats = db.prepare(`
  SELECT COUNT(e.id) AS paidCount,
         COALESCE(SUM(c.priceAed), 0) AS totalRevenueAed
  FROM enrollments e
  JOIN courses c ON c.id = e.courseId
  WHERE e.status = 'Paid'
`);

// Course Service functions
function getCourses() {
  return stmtGetCourses.all();
}

function getCourseBySlug(slug) {
  return stmtGetCourseBySlug.get(slug) || null;
}

function getCourseById(id) {
  return stmtGetCourseById.get(Number(id)) || null;
}

function createCourse({ title, slug, description, priceAed }) {
  const result = stmtInsertCourse.run(slug.trim(), title.trim(), description.trim(), Number(priceAed));
  return getCourseById(result.lastInsertRowid);
}

function updateCourse(id, { title, slug, description, priceAed }) {
  stmtUpdateCourse.run(title.trim(), slug.trim(), description.trim(), Number(priceAed), Number(id));
  return getCourseById(id);
}

function getLessonsByCourse(courseId) {
  return stmtGetLessonsByCourse.all(Number(courseId));
}

function getLesson(id) {
  return stmtGetLesson.get(Number(id)) || null;
}

function createLesson({ courseId, title, position, durationMinutes, videoFile = '', isPreview = 0 }) {
  const result = stmtInsertLesson.run(
    Number(courseId),
    title.trim(),
    Number(position) || 1,
    Number(durationMinutes) || 10,
    videoFile || '',
    isPreview ? 1 : 0
  );
  return getLesson(result.lastInsertRowid);
}

function updateLessonPosition(id, position) {
  stmtUpdateLessonPosition.run(Number(position), Number(id));
}

function reorderLesson(lessonId, direction) {
  const lesson = getLesson(lessonId);
  if (!lesson) return;
  const lessons = getLessonsByCourse(lesson.courseId);
  const idx = lessons.findIndex((l) => l.id === Number(lessonId));
  if (idx === -1) return;

  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= lessons.length) return;

  // Normalize positions 1..N then swap
  lessons.forEach((l, i) => {
    l.normPos = i + 1;
  });
  const temp = lessons[idx].normPos;
  lessons[idx].normPos = lessons[swapIdx].normPos;
  lessons[swapIdx].normPos = temp;

  for (const item of lessons) {
    stmtUpdateLessonPosition.run(item.normPos, item.id);
  }
}

function deleteLesson(id) {
  const lesson = getLesson(id);
  stmtDeleteLesson.run(Number(id));
  return lesson;
}

// Enrollment functions
function getEnrollment(userId, courseId) {
  if (!userId || !courseId) return null;
  return stmtGetEnrollment.get(Number(userId), Number(courseId)) || null;
}

function getEnrollmentById(id) {
  return stmtGetEnrollmentById.get(Number(id)) || null;
}

function getEnrollmentBySessionId(stripeSessionId) {
  if (!stripeSessionId) return null;
  return stmtGetEnrollmentBySessionId.get(String(stripeSessionId)) || null;
}

function createEnrollment(userId, courseId, stripeSessionId = null) {
  const existing = getEnrollment(userId, courseId);
  if (existing && existing.status === 'Paid') {
    return existing;
  }
  stmtInsertEnrollment.run(Number(userId), Number(courseId), stripeSessionId);
  return getEnrollment(userId, courseId);
}

function updateEnrollmentSession(enrollmentId, stripeSessionId) {
  stmtUpdateEnrollmentSession.run(String(stripeSessionId), Number(enrollmentId));
  return getEnrollmentById(enrollmentId);
}

function updateEnrollmentStatus(enrollmentId, status) {
  stmtUpdateEnrollmentStatus.run(String(status), Number(enrollmentId));
  return getEnrollmentById(enrollmentId);
}

function markWelcomeEmailSent(enrollmentId) {
  stmtMarkWelcomeEmailSent.run(Number(enrollmentId));
}

function getEnrollmentsByUser(userId) {
  if (!userId) return [];
  return stmtGetEnrollmentsByUser.all(Number(userId));
}

function canAccessLesson(user, lesson) {
  if (!lesson) return false;
  if (Number(lesson.isPreview) === 1) return true;
  if (!user) return false;
  if (user.role === 'admin') return true;
  const enrollment = getEnrollment(user.id, lesson.courseId);
  return Boolean(enrollment && enrollment.status === 'Paid');
}

// User functions
function getUserByEmail(email) {
  if (!email) return null;
  return stmtGetUserByEmail.get(email.trim()) || null;
}

function getUserById(id) {
  if (!id) return null;
  return stmtGetUserById.get(Number(id)) || null;
}

function createUser({ name, email, passwordHash, role = 'student' }) {
  const result = stmtInsertUser.run(name.trim(), email.trim().toLowerCase(), passwordHash, role);
  return getUserById(result.lastInsertRowid);
}

// Admin Dashboard functions
function getAllStudentsAndEnrollments() {
  return stmtGetAllStudentsEnrollments.all();
}

function getAdminStats() {
  const stats = stmtGetPaidStats.get() || { paidCount: 0, totalRevenueAed: 0 };
  return {
    paidCount: Number(stats.paidCount) || 0,
    totalRevenueAed: Number(stats.totalRevenueAed) || 0
  };
}

// Seed initial data
function seedCoursesIfEmpty(initialCourses, defaultVideoFile = 'sample-preview.mp4') {
  const existing = getCourses();
  if (existing.length > 0) {
    return;
  }

  for (const courseData of initialCourses) {
    const course = createCourse({
      slug: courseData.slug,
      title: courseData.title,
      description: courseData.description,
      priceAed: courseData.priceAed
    });

    if (Array.isArray(courseData.lessons)) {
      courseData.lessons.forEach((lesson, index) => {
        createLesson({
          courseId: course.id,
          title: lesson.title,
          position: index + 1,
          durationMinutes: lesson.durationMinutes,
          videoFile: lesson.videoFile || defaultVideoFile,
          isPreview: index === 0 ? 1 : 0
        });
      });
    }
  }
}

function seedAdminUser({ name = 'Mohamed Rafeeq (Admin)', email, passwordHash }) {
  if (!email || !passwordHash) return;
  const existing = getUserByEmail(email);
  if (!existing) {
    createUser({
      name,
      email,
      passwordHash,
      role: 'admin'
    });
  } else {
    stmtUpdateUserPasswordAndRole.run(passwordHash, 'admin', existing.id);
  }
}

module.exports = {
  getCourses,
  getCourseBySlug,
  getCourseById,
  createCourse,
  updateCourse,
  getLessonsByCourse,
  getLesson,
  createLesson,
  updateLessonPosition,
  reorderLesson,
  deleteLesson,
  createEnrollment,
  getEnrollment,
  getEnrollmentById,
  getEnrollmentBySessionId,
  getEnrollmentsByUser,
  updateEnrollmentSession,
  updateEnrollmentStatus,
  markWelcomeEmailSent,
  canAccessLesson,
  getUserByEmail,
  getUserById,
  createUser,
  getAllStudentsAndEnrollments,
  getAdminStats,
  seedCoursesIfEmpty,
  seedAdminUser
};
