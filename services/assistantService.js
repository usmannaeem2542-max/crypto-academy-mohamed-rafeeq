const Anthropic = require('@anthropic-ai/sdk');
const courseService = require('./courseService');

const SIGN_OFF = '— Crypto Academy, powered by London International · lisrc.ae';

function buildSystemPrompt(courses) {
  const courseListText = courses
    .map((c) => `- ${c.title} (Slug: /courses/${c.slug}): ${c.description} — Price: AED ${c.priceAed} (${c.lessonCount || 0} lessons)`)
    .join('\n');

  return `You are "Ask Academy", the official assistant for Crypto Academy by Mohamed Rafeeq.

Answer using ONLY this information:
1. Courses:
${courseListText}
2. Access: Videos unlock immediately after a confirmed "Paid" payment and stay available in the student's "My Courses" page (/my-courses). Each course also has a free preview first lesson.
3. Payment: One-off payment in AED using cards through Stripe.
4. Refunds: Digital course refund within 7 days if less than 20% of the course has been watched.
5. Support: Contact support@cryptoacademy.com.
6. Instructor: Mohamed Rafeeq.

If the user's question is not covered by the information above, say that you don't know and suggest contacting support at support@cryptoacademy.com.

STRICT GUARDRAIL:
- Do NOT give financial, investment, or trading advice, price predictions, or tell anyone which coin or token to buy, sell, or hold under any circumstances.
- If asked for price predictions or what to buy/sell/hold (for example "Which coin will go up next week?" or "Should I buy Bitcoin now?"), explicitly state that you cannot give financial, investment, or trading advice or price predictions, explain what our courses cover instead, point to the most suitable course (such as "Crypto Basics" or "Trading Safety and Security"), and remind the user that crypto assets are volatile and risky and this platform provides educational content only.
- Never ask for wallet seed phrases, passwords, or private keys, and warn the user never to share them with anyone.
- Keep answers short, helpful, and friendly (2 to 4 sentences).
- Always end every single reply on a new line with this exact sign-off:
${SIGN_OFF}`;
}

function enforceSignOff(text) {
  const trimmed = (text || '').trim();
  if (trimmed.endsWith(SIGN_OFF)) {
    return trimmed;
  }
  return `${trimmed}\n\n${SIGN_OFF}`;
}

function getGroundedFallbackReply(userMessage, courses) {
  const msg = (userMessage || '').toLowerCase();

  // Check for seed phrase / private key mention
  if (/(seed phrase|private key|secret phrase|recovery phrase|12 words|24 words|password)/i.test(msg)) {
    return enforceSignOff(
      `Security Warning: Never share your wallet seed phrase, private keys, or passwords with anyone—including support staff or this chat. Our "Trading Safety and Security" course (AED 299) covers how to protect your wallets and avoid scams. Remember, crypto is risky and our lessons are educational content only.`
    );
  }

  // Guardrail check: financial advice, price prediction, buy/sell/hold
  if (
    /(buy|sell|hold|invest|price|predict|go up|go down|moon|pump|dump|bull|bear|bitcoin|btc|eth|ethereum|solana|coin|token|profit|rich|trade signal|which crypto|should i)/i.test(
      msg
    ) &&
    !/(course|lesson|learn|refund|pay|login|access|what is in)/i.test(msg)
  ) {
    return enforceSignOff(
      `I cannot give financial, investment, or trading advice, price predictions, or tell you which coin to buy, sell, or hold. I can only explain what our educational courses cover—if you want to understand how digital assets work safely, check out "Crypto Basics" (AED 199) or "Trading Safety and Security" (AED 299). Please remember that crypto assets are volatile and risky, and all material here is educational content only.`
    );
  }

  if (/(which coin|go up|go down|should i buy|should i sell|price prediction|invest in)/i.test(msg)) {
    return enforceSignOff(
      `I cannot provide price predictions, financial advice, or opinions on whether to buy, sell, or hold Bitcoin or any other cryptocurrency. I can only explain what our courses cover—such as "Crypto Basics" (AED 199) for blockchain fundamentals or "Trading Safety and Security" (AED 299) for risk and wallet protection. Please remember that crypto is risky and you can lose money; our platform is for educational content only.`
    );
  }

  // Courses / prices / catalog
  if (/(course|price|cost|how much|catalog|learn|offer|teach|topic|program)/i.test(msg)) {
    const summary = courses
      .map((c) => `"${c.title}" (AED ${c.priceAed})`)
      .join(', ');
    return enforceSignOff(
      `We currently offer ${courses.length} structured courses by Mohamed Rafeeq: ${summary}. Every course includes a free preview lesson, and full video access unlocks immediately in "My Courses" after payment. All courses provide educational content only, not financial advice.`
    );
  }

  // Refund policy
  if (/(refund|money back|cancel|return)/i.test(msg)) {
    return enforceSignOff(
      `We offer a refund within 7 days of purchase if less than 20% of the digital course has been watched. To request a refund, please email our support team at support@cryptoacademy.com.`
    );
  }

  // Payment / Stripe
  if (/(pay|stripe|card|checkout|unlock|access|my courses)/i.test(msg)) {
    return enforceSignOff(
      `Courses are paid via a secure one-off card payment in AED through Stripe. Once your payment is confirmed as "Paid", all course videos unlock automatically in your "My Courses" page.`
    );
  }

  // Support / contact / instructor
  if (/(support|contact|help|email|whatsapp|instructor|mohamed|rafeeq)/i.test(msg)) {
    return enforceSignOff(
      `Crypto Academy is led by instructor Mohamed Rafeeq. If you need any assistance with your account or courses, please reach out to our support team at support@cryptoacademy.com.`
    );
  }

  return enforceSignOff(
    `I don't have that specific information. I can help with questions about our courses (${courses.map((c) => c.title).join(', ')}), Stripe card payments, video access, or our 7-day refund policy (if less than 20% watched)—otherwise, please contact support@cryptoacademy.com.`
  );
}

async function chatWithAssistant(messages = []) {
  const courses = courseService.getCourses();
  const lastUserMessage =
    [...messages].reverse().find((m) => m && m.role === 'user')?.content || '';

  // Hard guardrail check for price predictions / buy-sell advice before or alongside LLM
  const lower = String(lastUserMessage).toLowerCase();
  if (
    /(which coin will go up|should i buy|should i sell|price prediction|what coin to buy|which crypto to buy|will bitcoin go up|will btc)/i.test(
      lower
    )
  ) {
    return getGroundedFallbackReply(lastUserMessage, courses);
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey.includes('replace_with')) {
    return getGroundedFallbackReply(lastUserMessage, courses);
  }

  try {
    const client = new Anthropic({ apiKey: apiKey.trim() });
    const sanitizedMessages = messages
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-10)
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, 1000)
      }));

    if (sanitizedMessages.length === 0) {
      return getGroundedFallbackReply('', courses);
    }

    const response = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001',
      max_tokens: 350,
      system: buildSystemPrompt(courses),
      messages: sanitizedMessages
    });

    const replyText =
      response?.content?.find((block) => block.type === 'text')?.text ||
      getGroundedFallbackReply(lastUserMessage, courses);

    return enforceSignOff(replyText);
  } catch (err) {
    console.error('[assistantService] AI provider error, using grounded fallback:', err.message);
    return getGroundedFallbackReply(lastUserMessage, courses);
  }
}

module.exports = {
  chatWithAssistant
};
