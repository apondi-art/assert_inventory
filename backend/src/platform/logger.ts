import pino from 'pino';
import { config } from './config.js';

export const logger = pino({
  level: config().NODE_ENV === 'test' ? 'silent' : config().LOG_LEVEL,
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.password_hash', '*.token', '*.code'],
    censor: '[redacted]',
  },
  ...(config().NODE_ENV === 'development'
    ? { transport: { target: 'pino-pretty', options: { colorize: true, ignore: 'pid,hostname' } } }
    : {}),
});
