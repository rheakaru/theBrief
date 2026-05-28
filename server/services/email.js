const { Resend } = require('resend');

const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'noreply@thebrief.app';

const isPlaceholder = !RESEND_API_KEY ||
  RESEND_API_KEY === 'your-resend-api-key-here' ||
  RESEND_API_KEY.startsWith('re_placeholder') ||
  process.env.EMAIL_DEV_MODE === 'true';

let resend;
if (!isPlaceholder) {
  resend = new Resend(RESEND_API_KEY);
}

/**
 * Send a one-time password email to the user.
 * In dev mode (no real API key), logs the OTP to console instead.
 *
 * @param {string} email - Recipient email address
 * @param {string} otp   - 6-digit OTP string
 */
async function sendOTP(email, otp) {
  if (isPlaceholder) {
    console.log(`[DEV MODE] OTP for ${email}: ${otp}`);
    return;
  }

  await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: 'Your The Brief login code',
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: auto; padding: 32px;">
        <h2 style="margin-bottom: 8px;">Your login code</h2>
        <p style="font-size: 40px; font-weight: bold; letter-spacing: 8px; margin: 24px 0;">
          ${otp}
        </p>
        <p style="color: #666;">This code expires in 10 minutes. If you didn't request this, ignore this email.</p>
      </div>
    `,
  });
}

module.exports = { sendOTP };
