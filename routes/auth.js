const express = require('express');
const bcrypt = require('bcryptjs');
const courseService = require('../services/courseService');

const router = express.Router();

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function sanitizeReturnTo(returnTo) {
  if (typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//')) {
    return returnTo;
  }
  return '/my-courses';
}

// GET /register
router.get('/register', (req, res) => {
  if (req.session.user) {
    return res.redirect('/my-courses');
  }
  res.render('register', {
    title: 'Student Sign-Up · Crypto Academy by Mohamed Rafeeq',
    error: null,
    formData: { name: '', email: '' },
    returnTo: sanitizeReturnTo(req.query.returnTo || '/my-courses')
  });
});

// POST /register
router.post('/register', async (req, res) => {
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  const returnTo = sanitizeReturnTo(req.body.returnTo || '/my-courses');

  if (!name || name.length < 2) {
    return res.status(400).render('register', {
      title: 'Student Sign-Up · Crypto Academy',
      error: 'Please enter your full name (at least 2 characters).',
      formData: { name, email },
      returnTo
    });
  }

  if (!isValidEmail(email)) {
    return res.status(400).render('register', {
      title: 'Student Sign-Up · Crypto Academy',
      error: 'Please enter a valid email address.',
      formData: { name, email },
      returnTo
    });
  }

  if (password.length < 8) {
    return res.status(400).render('register', {
      title: 'Student Sign-Up · Crypto Academy',
      error: 'Password must be at least 8 characters long.',
      formData: { name, email },
      returnTo
    });
  }

  const existing = courseService.getUserByEmail(email);
  if (existing) {
    return res.status(400).render('register', {
      title: 'Student Sign-Up · Crypto Academy',
      error: 'An account with this email already exists. Please log in instead.',
      formData: { name, email },
      returnTo
    });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = courseService.createUser({
    name,
    email,
    passwordHash,
    role: 'student'
  });

  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };

  return res.redirect(returnTo);
});

// GET /login
router.get('/login', (req, res) => {
  if (req.session.user) {
    return res.redirect('/my-courses');
  }
  res.render('login', {
    title: 'Student Login · Crypto Academy by Mohamed Rafeeq',
    error: null,
    formData: { email: '' },
    returnTo: sanitizeReturnTo(req.query.returnTo || '/my-courses')
  });
});

// POST /login
router.post('/login', async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  const returnTo = sanitizeReturnTo(req.body.returnTo || '/my-courses');

  if (!isValidEmail(email) || !password) {
    return res.status(400).render('login', {
      title: 'Student Login · Crypto Academy',
      error: 'Please enter a valid email and password.',
      formData: { email },
      returnTo
    });
  }

  const userRecord = courseService.getUserByEmail(email);
  if (!userRecord) {
    return res.status(401).render('login', {
      title: 'Student Login · Crypto Academy',
      error: 'Invalid email or password.',
      formData: { email },
      returnTo
    });
  }

  const valid = await bcrypt.compare(password, userRecord.passwordHash);
  if (!valid) {
    return res.status(401).render('login', {
      title: 'Student Login · Crypto Academy',
      error: 'Invalid email or password.',
      formData: { email },
      returnTo
    });
  }

  req.session.user = {
    id: userRecord.id,
    name: userRecord.name,
    email: userRecord.email,
    role: userRecord.role
  };

  if (userRecord.role === 'admin' && returnTo === '/my-courses') {
    return res.redirect('/admin');
  }

  return res.redirect(returnTo);
});

// POST /logout & GET /logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// GET /my-courses — Shows only logged-in student's enrollments with status "Paid"
router.get('/my-courses', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login?returnTo=/my-courses');
  }

  const allEnrollments = courseService.getEnrollmentsByUser(req.session.user.id);
  const paidEnrollments = allEnrollments.filter((e) => e.status === 'Paid');
  const pendingEnrollments = allEnrollments.filter((e) => e.status === 'Pending');

  res.render('my-courses', {
    title: 'My Courses · Crypto Academy by Mohamed Rafeeq',
    paidEnrollments,
    pendingEnrollments
  });
});

module.exports = router;
