import nodemailer, { type Transporter } from 'nodemailer';

export interface PasswordResetEmailPayload {
  to: string;
  fullName: string;
  resetUrl: string;
  expiresMinutes: number;
}

export interface EmailDispatchResult {
  deliveryMode: 'smtp' | 'ethereal' | 'sandbox';
  previewEmailUrl: string | null;
}

let cachedEtherealTransporter: Transporter | null = null;

async function getTransporter(): Promise<{
  transporter: Transporter | null;
  mode: 'smtp' | 'ethereal' | 'sandbox';
}> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (host && user && pass) {
    const port = Number(process.env.SMTP_PORT) || 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
    return { transporter, mode: 'smtp' };
  }

  if (process.env.NODE_ENV === 'production') {
    return { transporter: null, mode: 'sandbox' };
  }

  if (cachedEtherealTransporter) {
    return { transporter: cachedEtherealTransporter, mode: 'ethereal' };
  }

  try {
    const testAccount = await Promise.race([
      nodemailer.createTestAccount(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Ethereal timeout')), 3500)
      ),
    ]);
    cachedEtherealTransporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    return { transporter: cachedEtherealTransporter, mode: 'ethereal' };
  } catch {
    return { transporter: null, mode: 'sandbox' };
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendPasswordResetEmail(
  payload: PasswordResetEmailPayload
): Promise<EmailDispatchResult> {
  const { to, fullName, resetUrl, expiresMinutes } = payload;
  const from =
    process.env.SMTP_FROM?.trim() || 'SmartAttend OUTR <no-reply@outr.ac.in>';
  const safeName = escapeHtml(fullName || 'OUTR Member');
  const safeUrl = escapeHtml(resetUrl);

  const subject = 'SmartAttend – OUTR | Password Recovery Link';
  const textBody = [
    `Hello ${fullName || 'OUTR Member'},`,
    '',
    'We received a request to reset the password for your SmartAttend – OUTR account.',
    `Open the secure recovery link below within ${expiresMinutes} minutes to set a new password:`,
    '',
    resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email. Your existing password remains unchanged.',
    '',
    'Odisha University of Technology and Research, Bhubaneswar',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; padding:32px 16px; color:#0f172a;">
      <div style="max-width:520px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:32px;">
        <p style="margin:0 0 8px; font-size:12px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; color:#0B2545;">
          Odisha University of Technology and Research
        </p>
        <h1 style="margin:0 0 16px; font-size:20px; font-weight:700; color:#0f172a;">
          Password Recovery Verification
        </h1>
        <p style="margin:0 0 14px; font-size:14px; line-height:1.6; color:#334155;">
          Hello ${safeName},
        </p>
        <p style="margin:0 0 22px; font-size:14px; line-height:1.6; color:#334155;">
          We received a request to reset your SmartAttend account password. Click the button below to verify your email and choose a new password. This link expires in <strong>${expiresMinutes} minutes</strong> and can only be used once.
        </p>
        <div style="margin:24px 0;">
          <a href="${safeUrl}" style="display:inline-block; background:#0B2545; color:#ffffff; text-decoration:none; font-size:14px; font-weight:600; padding:12px 24px; border-radius:8px;">
            Reset Your Password
          </a>
        </div>
        <p style="margin:0 0 8px; font-size:12px; color:#64748b;">
          If the button does not work, copy and paste this URL into your browser:
        </p>
        <p style="margin:0 0 20px; font-size:12px; word-break:break-all; color:#0B2545;">
          ${safeUrl}
        </p>
        <hr style="border:none; border-top:1px solid #e2e8f0; margin:20px 0;" />
        <p style="margin:0; font-size:12px; line-height:1.5; color:#64748b;">
          If you did not request this password reset, no action is needed and your account remains secure.
        </p>
      </div>
    </div>
  `;

  const { transporter, mode } = await getTransporter();
  if (!transporter) {
    console.info(
      `[SmartAttend Mailer] Sandbox password recovery URL for ${to}: ${resetUrl}`
    );
    return { deliveryMode: 'sandbox', previewEmailUrl: null };
  }

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text: textBody,
      html: htmlBody,
    });
    const previewUrl =
      mode === 'ethereal' ? nodemailer.getTestMessageUrl(info) || null : null;
    return {
      deliveryMode: mode,
      previewEmailUrl: previewUrl,
    };
  } catch (err) {
    console.error('[SmartAttend Mailer] Email dispatch failed, falling back to sandbox:', err);
    return { deliveryMode: 'sandbox', previewEmailUrl: null };
  }
}
