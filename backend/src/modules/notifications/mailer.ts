import nodemailer from 'nodemailer';
import { config } from '../../platform/config.js';
import { logger } from '../../platform/logger.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Branded HTML email using the County palette (lake blue + gold). All dynamic text is escaped. */
export function emailHtml(title: string, body: string, link?: string, cta = 'Open IAMRS'): string {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden">
<tr><td style="background:#062b40;padding:18px 28px"><span style="color:#fff;font-size:17px;font-weight:700">County Government of Kisumu</span><br><span style="color:#f2ba21;font-size:12px;letter-spacing:.4px">INTEGRATED ASSET REGISTER &amp; MANAGEMENT SYSTEM</span></td></tr>
<tr><td style="height:4px;background:#f2ba21"></td></tr>
<tr><td style="padding:28px"><h1 style="margin:0 0 14px;font-size:19px;line-height:1.3">${esc(title)}</h1>
<p style="margin:0 0 22px;font-size:14px;line-height:1.7;color:#475569;white-space:pre-line">${esc(body)}</p>
${link ? `<a href="${esc(link)}" style="display:inline-block;background:#0b6a9e;color:#fff;text-decoration:none;padding:11px 22px;border-radius:7px;font-size:14px;font-weight:600">${esc(cta)}</a>` : ''}
</td></tr>
<tr><td style="background:#f8fafc;padding:14px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b">Automated message — please do not reply. &copy; ${year} County Government of Kisumu.</td></tr>
</table></td></tr></table></body></html>`;
}

let transport: nodemailer.Transporter | null | undefined;

function getTransport(): nodemailer.Transporter | null {
  if (transport !== undefined) return transport;
  const url = config().SMTP_URL;
  transport = url ? nodemailer.createTransport(url) : null;
  return transport;
}

export async function sendMail(to: string, subject: string, text: string, html?: string): Promise<void> {
  const t = getTransport();
  if (!t) {
    logger.info({ to, subject }, 'email (no SMTP_URL configured — logged only)');
    if (config().NODE_ENV === 'development') console.log(`\n--- EMAIL to ${to}: ${subject}\n${text}\n`);
    return;
  }
  await t.sendMail({ from: config().MAIL_FROM, to, subject, text, html });
}
