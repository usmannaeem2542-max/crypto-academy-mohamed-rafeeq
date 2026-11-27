const nodemailer = require('nodemailer');

async function sendWelcomeEmail({ studentName, studentEmail, courseTitle, amountAed, dateStr }) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const fromEmail = process.env.SMTP_FROM || 'support@cryptoacademy.com';
  const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const myCoursesUrl = `${baseUrl}/my-courses`;
  const formattedDate = dateStr || new Date().toISOString().split('T')[0];

  const textBody = `Hello ${studentName},

Welcome to Crypto Academy! Your enrollment is confirmed and your lessons are now unlocked.

Receipt & Course Details:
- Student: ${studentName}
- Course: ${courseTitle}
- Amount Paid: AED ${amountAed}
- Date: ${formattedDate}

Access your course anytime here:
${myCoursesUrl}

Need help? Contact our support team at support@cryptoacademy.com.

Educational content only. Not financial advice.
Crypto Academy · built at London International · lisrc.ae · by Mohamed Rafeeq`;

  const htmlBody = `
  <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0a1024; color: #f8fafc; padding: 32px; border-radius: 12px; border: 1px solid #1e293b;">
    <h2 style="color: #f5b841; margin-top: 0;">Welcome to your course</h2>
    <p>Hello <strong>${studentName}</strong>,</p>
    <p>Thank you for enrolling at <strong>Crypto Academy</strong>! Your payment has been confirmed and your video lessons are now unlocked.</p>
    <div style="background: #111a36; padding: 18px; border-radius: 8px; border-left: 4px solid #f5b841; margin: 20px 0;">
      <p style="margin: 6px 0;"><strong>Student Name:</strong> ${studentName}</p>
      <p style="margin: 6px 0;"><strong>Course Title:</strong> ${courseTitle}</p>
      <p style="margin: 6px 0;"><strong>Amount Paid:</strong> AED ${amountAed}</p>
      <p style="margin: 6px 0;"><strong>Date:</strong> ${formattedDate}</p>
    </div>
    <p style="margin: 24px 0;">
      <a href="${myCoursesUrl}" style="background: #f5b841; color: #070b19; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 700; display: inline-block;">Go to My Courses</a>
    </p>
    <p style="font-size: 14px; color: #cbd5e1;">Need assistance? Contact support at <a href="mailto:support@cryptoacademy.com" style="color: #f5b841;">support@cryptoacademy.com</a>.</p>
    <hr style="border: none; border-top: 1px solid #1e293b; margin: 24px 0;" />
    <p style="font-size: 12px; color: #94a3b8; margin-bottom: 4px;">Educational content only. Not financial advice.</p>
    <p style="font-size: 12px; color: #64748b; margin-top: 0;">Crypto Academy · built at London International · lisrc.ae · by Mohamed Rafeeq</p>
  </div>`;

  // If SMTP is unconfigured or still using placeholder values, log cleanly and skip network failure
  if (!host || host === 'smtp.example.com' || !user || user === 'your-smtp-username') {
    console.log(`[emailService] SMTP in test/placeholder mode. Would send "Welcome to your course" to ${studentEmail} for "${courseTitle}" (AED ${amountAed}).`);
    return { sent: true, simulated: true };
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });

  await transporter.sendMail({
    from: `"Crypto Academy" <${fromEmail}>`,
    to: studentEmail,
    subject: 'Welcome to your course',
    text: textBody,
    html: htmlBody
  });

  return { sent: true, simulated: false };
}

module.exports = {
  sendWelcomeEmail
};
