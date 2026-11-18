import { BrevoClient } from '@getbrevo/brevo';
import dotenv from 'dotenv';

dotenv.config();

const brevo = new BrevoClient({ apiKey: process.env.BREVO_API_KEY || '' });

export function emailHtml(title: string, body: string, link?: string, ctaLabel = 'View Details'): string {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:10px;overflow:hidden;box-shadow:0 2px 12px rgba(15,23,42,0.10);">
          <!-- Header -->
          <tr>
            <td style="background:#0f172a;padding:0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="padding:22px 32px 0 32px;">
                    <span style="color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:-0.5px;">Kat<span style="color:#0ea5e9;">IMS</span></span>
                    <span style="color:#94a3b8;font-size:11px;margin-left:10px;font-weight:400;letter-spacing:0.5px;text-transform:uppercase;">Katito Municipality</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:0 0 0 0;">
                    <div style="height:4px;background:linear-gradient(90deg,#0ea5e9 0%,#38bdf8 60%,#7dd3fc 100%);margin-top:14px;"></div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:36px 32px 28px 32px;">
              <h2 style="margin:0 0 16px;font-size:20px;font-weight:700;color:#0f172a;line-height:1.3;">${title}</h2>
              <div style="width:40px;height:3px;background:#0ea5e9;border-radius:2px;margin-bottom:20px;"></div>
              <p style="margin:0 0 28px;color:#475569;font-size:14px;line-height:1.75;">${body}</p>
              ${link ? `<a href="${link}" style="display:inline-block;padding:12px 28px;background:#0ea5e9;color:#ffffff;text-decoration:none;border-radius:7px;font-size:14px;font-weight:600;letter-spacing:0.2px;box-shadow:0 2px 6px rgba(14,165,233,0.35);">${ctaLabel}</a>` : ''}
            </td>
          </tr>
          <!-- Divider -->
          <tr>
            <td style="padding:0 32px;">
              <div style="height:1px;background:#e2e8f0;"></div>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;padding:18px 32px;border-radius:0 0 10px 10px;">
              <p style="margin:0 0 4px;color:#64748b;font-size:12px;line-height:1.5;">This is an automated notification from <strong style="color:#0f172a;">KatIMS</strong> — Katito Municipality Integrated Management System. Please do not reply to this email.</p>
              <p style="margin:0;color:#94a3b8;font-size:11px;">&copy; ${year} Katito Municipality. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface MailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendMail(options: MailOptions): Promise<boolean> {
  try {
    console.log(`[mailer] Attempting to send email to ${options.to}`);
    await brevo.transactionalEmails.sendTransacEmail({
      to: [{ email: options.to }],
      subject: options.subject,
      htmlContent: options.html,
      sender: { name: 'KatIMS', email: process.env.MAIL_USER || 'katitoims@gmail.com' },
    });
    console.log(`[mailer] Email sent successfully to ${options.to}`);
    return true;
  } catch (error: any) {
    console.error(`[mailer] Failed to send email to ${options.to} — ${error.message}`);
    throw { status: 500, message: 'Unable to send the email at this time. Please try again later or contact your administrator.' };
  }
}

export async function sendPasswordResetEmail(
  email: string,
  resetToken: string,
  frontendUrl: string
): Promise<boolean> {
  const resetUrl = `${frontendUrl}/reset-password?token=${resetToken}`;

  return sendMail({
    to: email,
    subject: 'Password Reset - KatIMS',
    html: emailHtml(
      'Password Reset Request',
      `You requested a password reset for your KatIMS account. Click the button below to reset your password. This link will expire in 1 hour.<br><br>If you didn't request this, please ignore this email.`,
      resetUrl
    ),
  });
}

export async function sendStaffInvitationEmail(
  email: string,
  invitationToken: string,
  departmentName: string,
  frontendUrl: string
): Promise<boolean> {
  const registerUrl = `${frontendUrl}/register?invite=${invitationToken}&email=${encodeURIComponent(email)}`;

  return sendMail({
    to: email,
    subject: `Invitation to join ${departmentName} - KatIMS`,
    html: emailHtml(
      "You're Invited to Join KatIMS",
      `You have been added as staff to the <strong style="color:#1e293b;">${departmentName}</strong> department. Click the button below to complete your registration. This invitation will expire in 7 days.`,
      registerUrl
    ),
  });
}
