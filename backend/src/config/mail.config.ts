import dotenv from 'dotenv';

dotenv.config();

export const mailConfig = {
  host: process.env.MAIL_HOST || 'smtp.gmail.com',
  port: Number(process.env.MAIL_PORT) || 587,
  secure: false,
  user: process.env.MAIL_USER || '',
  pass: process.env.MAIL_PASS || '',
  from: process.env.MAIL_FROM || 'KatIMS <noreply@katims.com>',
};

const rawFrontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
export const frontendUrl = rawFrontendUrl.replace(/\/$/, '');
