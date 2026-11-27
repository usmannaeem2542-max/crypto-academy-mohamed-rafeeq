const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const Stripe = require('stripe');
const courseService = require('../services/courseService');
const emailService = require('../services/emailService');

const router = express.Router();

// Initial courses array for seeding on first startup (Class 2 · P1 & P2)
const initialCourses = [
  {
    title: 'Crypto Basics',
    slug: 'crypto-basics',
    priceAed: 199,
    description:
      'Master blockchain fundamentals, how Bitcoin and Ethereum work, public vs. private keys, and how to read market mechanics safely without hype.',
    lessons: [
      { title: '1. Welcome & How Blockchain Actually Works (Free Preview)', durationMinutes: 12 },
      { title: '2. Bitcoin vs. Ethereum: Ledgers, Consensus & Smart Contracts', durationMinutes: 18 },
      { title: '3. Public Keys, Private Keys & How Wallets Store Access', durationMinutes: 15 },
      { title: '4. Understanding Market Cap, Liquidity & Volatility Risks', durationMinutes: 20 },
      { title: '5. Centralized vs. Decentralized Exchanges Explained', durationMinutes: 16 },
      { title: '6. Building a Safe Personal Learning Checklist', durationMinutes: 14 }
    ]
  },
  {
    title: 'Trading Safety and Security',
    slug: 'trading-safety',
    priceAed: 299,
    description:
      'Protect your digital assets with cold storage workflows, hardware wallets, phishing defense, smart-contract approval hygiene, and risk controls.',
    lessons: [
      { title: '1. The Threat Landscape: Why Most Losses Are Preventable (Free Preview)', durationMinutes: 14 },
      { title: '2. Hot Wallets vs. Cold Hardware Wallets Step by Step', durationMinutes: 22 },
      { title: '3. Seed Phrase Storage Rules & Multi-Signature Basics', durationMinutes: 19 },
      { title: '4. Spotting Phishing Sites, Fake Airdrops & Drainer Links', durationMinutes: 17 },
      { title: '5. Reviewing & Revoking Token Approvals Safely', durationMinutes: 15 },
      { title: '6. Exchange Security: 2FA, Hardware Keys & Withdrawal Whitelists', durationMinutes: 18 },
      { title: '7. Position Sizing, Volatility Risk & Emotional Discipline', durationMinutes: 21 },
      { title: '8. Incident Response: What to Do If a Wallet Is Compromised', durationMinutes: 16 }
    ]
  },
  {
    title: 'DeFi for Beginners',
    slug: 'defi-beginners',
    priceAed: 399,
    description:
      'Understand decentralized finance from the ground up: automated market makers, liquidity pools, stablecoins, lending protocols, and smart-contract risks.',
    lessons: [
      { title: '1. What Is DeFi? Moving from Custodial to Self-Custody (Free Preview)', durationMinutes: 15 },
      { title: '2. How Smart Contracts Power Decentralized Applications', durationMinutes: 18 },
      { title: '3. Stablecoins Explained: Fiat-Backed, Crypto-Backed & Risks', durationMinutes: 20 },
      { title: '4. Decentralized Exchanges (DEXs) & Automated Market Makers', durationMinutes: 24 },
      { title: '5. Liquidity Pools, Slippage & Impermanent Loss Demystified', durationMinutes: 22 },
      { title: '6. Decentralized Lending, Borrowing & Collateral Health Factors', durationMinutes: 19 },
      { title: '7. Gas Fees, Layer-2 Rollups & Cross-Chain Bridge Risks', durationMinutes: 17 },
      { title: '8. Auditing Protocol Risk: TVL, Audits & Admin Keys', durationMinutes: 21 },
      { title: '9. Using Block Explorers to Verify On-Chain Transactions', durationMinutes: 16 },
      { title: '10. DeFi Safety Capstone & Long-Term Learning Roadmap', durationMinutes: 18 }
    ]
  }
];

function isRealStripeKey(key) {
  return Boolean(
    key &&
      key.startsWith('sk_test_') &&
      !key.includes('replace_with') &&
      key !== 'sk_test_...' &&
      key.length > 20
  );
}

const CourseIcons = {
  'crypto-basics': 'bi-Cpu-fill',
  'trading-safety': 'bi-shield-lock-fill',
  'defi-beginners': 'bi-diagram-3-fill'
};

function enrichCourseIcon(course) {
  if (!course) return null;
  const iconMap = {
    'crypto-basics': 'bi-currency-bitcoin',
    'trading-safety': 'bi-shield-check',
    'defi-beginners': 'bi-layers-half'
  };
  return {
    ...course,
    icon: iconMap[course.slug] || 'bi-mortarboard-fill'
  };
}

// GET /courses — Course Catalogue
router.get('/courses', (req, res) => {
  const courses = courseService.getCourses().map(enrichCourseIcon);
  const userEnrollments = req.session.user
    ? courseService.getEnrollmentsByUser(req.session.user.id)
    : [];
  const enrollmentMap = {};
  for (const enr of userEnrollments) {
    enrollmentMap[enr.courseId] = enr.status;
  }

  res.render('courses', {
    title: 'Our Courses · Crypto Academy by Mohamed Rafeeq',
    courses,
    enrollmentMap
  });
});

// GET /courses/:slug — Course Detail Page
router.get('/courses/:slug', (req, res) => {
  const rawCourse = courseService.getCourseBySlug(req.params.slug);
  if (!rawCourse) {
    return res.status(404).render('404', {
      title: 'Course Not Found · Crypto Academy',
      message: 'The course you are looking for could not be found.'
    });
  }

  const course = enrichCourseIcon(rawCourse);
  const lessons = courseService.getLessonsByCourse(course.id);
  const user = req.session.user || null;
  const enrollment = user ? courseService.getEnrollment(user.id, course.id) : null;
  const isPaid = Boolean((enrollment && enrollment.status === 'Paid') || (user && user.role === 'admin'));

  res.render('course', {
    title: `${course.title} · Crypto Academy by Mohamed Rafeeq`,
    course,
    lessons,
    enrollment,
    isPaid,
    canceled: req.query.canceled === '1'
  });
});

// POST /courses/:slug/buy — Initiate Stripe Checkout
router.post('/courses/:slug/buy', async (req, res) => {
  const course = courseService.getCourseBySlug(req.params.slug);
  if (!course) {
    return res.status(404).send('Course not found');
  }

  if (!req.session.user) {
    return res.redirect(`/login?returnTo=${encodeURIComponent(`/courses/${course.slug}`)}`);
  }

  const user = req.session.user;
  const existing = courseService.getEnrollment(user.id, course.id);
  if (existing && existing.status === 'Paid') {
    return res.redirect(`/courses/${course.slug}`);
  }

  // First save enrollment with status "Pending" through courseService
  const enrollment = courseService.createEnrollment(user.id, course.id, null);
  const baseUrl = (process.env.BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const stripeKey = process.env.STRIPE_SECRET_KEY;

  if (isRealStripeKey(stripeKey)) {
    try {
      const stripe = new Stripe(stripeKey);
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: user.email,
        line_items: [
          {
            price_data: {
              currency: 'aed',
              unit_amount: Number(course.priceAed) * 100,
              product_data: {
                name: course.title,
                description: course.description
              }
            },
            quantity: 1
          }
        ],
        success_url: `${baseUrl}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/courses/${course.slug}?canceled=1`
      });

      courseService.updateEnrollmentSession(enrollment.id, session.id);
      return res.redirect(303, session.url);
    } catch (err) {
      console.error('[Stripe Checkout Error]:', err.message);
      return res.status(500).render('payment-success', {
        title: 'Checkout Error · Crypto Academy',
        paid: false,
        course,
        errorMessage: `Stripe error: ${err.message}. Check STRIPE_SECRET_KEY in .env.`
      });
    }
  } else {
    // Interactive Test-Mode Checkout Simulator when STRIPE_SECRET_KEY in .env is still placeholder
    const mockSessionId = `cs_test_sim_${enrollment.id}_${Date.now()}`;
    courseService.updateEnrollmentSession(enrollment.id, mockSessionId);
    return res.redirect(`/test-checkout?session_id=${encodeURIComponent(mockSessionId)}`);
  }
});

// GET /test-checkout — Local Stripe Test Mode Checkout UI when STRIPE_SECRET_KEY is placeholder
router.get('/test-checkout', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  const sessionId = req.query.session_id;
  const enrollment = courseService.getEnrollmentBySessionId(sessionId);
  if (!enrollment || enrollment.userId !== req.session.user.id) {
    return res.status(403).send('Invalid checkout session.');
  }
  const course = courseService.getCourseById(enrollment.courseId);
  res.render('test-checkout', {
    title: 'Stripe Test Checkout · Crypto Academy',
    enrollment,
    course,
    sessionId
  });
});

// POST /test-checkout/complete — Record simulated Stripe payment state on server
router.post('/test-checkout/complete', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  const { session_id, action } = req.body;
  const enrollment = courseService.getEnrollmentBySessionId(session_id);
  if (!enrollment || enrollment.userId !== req.session.user.id) {
    return res.status(403).send('Forbidden');
  }

  req.session.simulatedStripePaid = req.session.simulatedStripePaid || {};
  if (action === 'pay') {
    req.session.simulatedStripePaid[session_id] = 'paid';
    return res.redirect(`/payment-success?session_id=${encodeURIComponent(session_id)}`);
  } else {
    req.session.simulatedStripePaid[session_id] = 'unpaid';
    return res.redirect(`/courses/${enrollment.courseSlug}?canceled=1`);
  }
});

// GET /payment-success — Verify payment with Stripe on the server, never trust redirect alone
router.get('/payment-success', async (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  const sessionId = req.query.session_id;
  if (!sessionId) {
    return res.redirect('/courses');
  }

  const enrollment = courseService.getEnrollmentBySessionId(sessionId);
  if (!enrollment || enrollment.userId !== req.session.user.id) {
    return res.status(403).render('404', {
      title: 'Access Denied · Crypto Academy',
      message: 'This payment session does not belong to your account.'
    });
  }

  const course = courseService.getCourseById(enrollment.courseId);
  const lessons = courseService.getLessonsByCourse(course.id);
  const stripeKey = process.env.STRIPE_SECRET_KEY;

  let paymentConfirmed = false;

  if (enrollment.status === 'Paid') {
    paymentConfirmed = true;
  } else if (isRealStripeKey(stripeKey) && !String(sessionId).startsWith('cs_test_sim_')) {
    try {
      const stripe = new Stripe(stripeKey);
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session && session.payment_status === 'paid') {
        paymentConfirmed = true;
      }
    } catch (err) {
      console.error('[Stripe Verification Error]:', err.message);
      paymentConfirmed = false;
    }
  } else if (
    String(sessionId).startsWith('cs_test_sim_') &&
    req.session.simulatedStripePaid &&
    req.session.simulatedStripePaid[sessionId] === 'paid'
  ) {
    paymentConfirmed = true;
  }

  if (paymentConfirmed) {
    const updated = courseService.updateEnrollmentStatus(enrollment.id, 'Paid');

    // Send welcome & receipt email once per enrollment
    if (!updated.welcomeEmailSentAt) {
      try {
        await emailService.sendWelcomeEmail({
          studentName: updated.userName,
          studentEmail: updated.userEmail,
          courseTitle: updated.courseTitle,
          amountAed: updated.coursePriceAed,
          dateStr: new Date().toISOString().split('T')[0]
        });
        courseService.markWelcomeEmailSent(updated.id);
      } catch (emailErr) {
        console.error('[Welcome Email Error]:', emailErr.message);
      }
    }

    return res.render('payment-success', {
      title: 'Payment Successful · Crypto Academy',
      paid: true,
      course,
      firstLesson: lessons[0] || null,
      enrollment: updated
    });
  }

  // Otherwise stays "Pending"
  return res.render('payment-success', {
    title: 'Payment Not Completed · Crypto Academy',
    paid: false,
    course,
    firstLesson: null,
    enrollment
  });
});

// GET /lessons/:id — Lesson Player Page (or Lock Screen if unpaid and not preview)
router.get('/lessons/:id', (req, res) => {
  const lesson = courseService.getLesson(req.params.id);
  if (!lesson) {
    return res.status(404).render('404', {
      title: 'Lesson Not Found · Crypto Academy',
      message: 'The requested lesson does not exist.'
    });
  }

  const course = courseService.getCourseById(lesson.courseId);
  const allLessons = courseService.getLessonsByCourse(lesson.courseId);
  const currentIndex = allLessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;

  const user = req.session.user || null;
  const canWatch = courseService.canAccessLesson(user, lesson);
  const enrollment = user ? courseService.getEnrollment(user.id, lesson.courseId) : null;
  const isCoursePaid = Boolean((enrollment && enrollment.status === 'Paid') || (user && user.role === 'admin'));

  res.render('lesson', {
    title: `${lesson.title} · ${course.title} · Crypto Academy`,
    course,
    lesson,
    allLessons,
    prevLesson,
    nextLesson,
    canWatch,
    isCoursePaid,
    watermarkEmail: user ? user.email : 'Free Preview · Crypto Academy'
  });
});

// GET /video/:lessonId — Protected HTTP Range Video Streaming
router.get('/video/:lessonId', (req, res) => {
  const lesson = courseService.getLesson(req.params.lessonId);
  if (!lesson) {
    return res.status(404).send('Lesson not found');
  }

  const user = req.session.user || null;
  const allowed = courseService.canAccessLesson(user, lesson);
  if (!allowed) {
    return res.status(403).send('403 Forbidden: Active "Paid" enrollment required to stream this video.');
  }

  const os = require('node:os');
  const videoDir =
    process.env.VIDEO_DIR ||
    (process.env.VERCEL ? path.join(os.tmpdir(), 'uploads', 'videos') : path.join(__dirname, '..', 'uploads', 'videos'));
  const requestedFile = lesson.videoFile || 'sample-preview.mp4';
  const safeFileName = path.basename(requestedFile);
  let filePath = path.join(videoDir, safeFileName);

  // Fallback to sample-preview.mp4 if specific uploaded file is missing
  if (!fs.existsSync(filePath)) {
    const fallbackCandidates = [
      path.join(videoDir, 'sample-preview.mp4'),
      path.join(__dirname, '..', 'uploads', 'videos', 'sample-preview.mp4'),
      path.join(__dirname, '..', 'assets', 'sample-preview.mp4')
    ];
    filePath = fallbackCandidates.find((p) => fs.existsSync(p)) || '';
    if (!filePath) {
      return res.status(404).send('Video file not found on server.');
    }
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  res.setHeader('Cache-Control', 'private, no-store');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (start >= fileSize || end >= fileSize || isNaN(start) || isNaN(end) || start > end) {
      res.writeHead(416, {
        'Content-Range': `bytes */${fileSize}`
      });
      return res.end();
    }

    const chunkSize = end - start + 1;
    const fileStream = fs.createReadStream(filePath, { start, end });
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': 'video/mp4'
    });
    fileStream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': 'video/mp4'
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

module.exports = {
  router,
  initialCourses,
  enrichCourseIcon
};
