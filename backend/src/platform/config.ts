import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  LOG_LEVEL: z.string().default('info'),
  APP_URL: z.string().url().default('http://localhost:3000'),

  DATABASE_URL: z.string().default('postgres://iamrs:iamrs@localhost:5433/iamrs'),
  DB_POOL_MAX: z.coerce.number().default(10),
  DB_SSL: bool.default(false),

  SESSION_SECRET: z.string().min(16).default('dev-only-session-secret-change-me'),
  QR_HMAC_SECRET: z.string().min(16).default('dev-only-qr-secret-change-me'),
  FIELD_ENCRYPTION_KEY: z.string().min(16).default('dev-only-field-key-change-me!!'),
  MFA_REQUIRED: bool.default(true),
  SESSION_IDLE_MINUTES: z.coerce.number().default(15),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().default(8),
  SINGLE_SESSION: bool.default(true),
  COOKIE_SECURE: bool.optional(),

  STORAGE_DRIVER: z.enum(['s3', 'local']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./uploads'),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('iamrs'),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: bool.default(true),
  MAX_UPLOAD_MB: z.coerce.number().default(25),

  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('Kisumu County IAMRS <noreply@kisumu.go.ke>'),

  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  ADMIN_NAME: z.string().default('Head of AMU'),

  SEED: z.enum(['none', 'reference', 'demo']).default('reference'),
  MIGRATE_ON_START: bool.default(false),
  RUN_WORKER: bool.default(true),
  ROLE: z.enum(['all', 'web', 'api', 'worker']).default('all'),
});

export type Config = z.infer<typeof schema>;

let cached: Config | undefined;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${msg}`);
  }
  const c = parsed.data;
  if (c.NODE_ENV === 'production') {
    const weak = ['SESSION_SECRET', 'QR_HMAC_SECRET', 'FIELD_ENCRYPTION_KEY'] as const;
    for (const k of weak) {
      if (c[k].startsWith('dev-only')) throw new Error(`${k} must be set in production`);
    }
  }
  return c;
}

export function config(): Config {
  cached ??= loadConfig();
  return cached;
}

export function resetConfigForTests(): void {
  cached = undefined;
}

export const cookieSecure = (): boolean => config().COOKIE_SECURE ?? config().NODE_ENV === 'production';
