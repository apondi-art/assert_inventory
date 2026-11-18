require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const isDev = env === 'development';

// Detect if using local database (localhost/127.0.0.1/unix socket) or remote (Supabase, etc.)
const dbUrl = process.env.DATABASE_URL || '';
const isLocalDB = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1') || dbUrl.includes('/var/run/postgresql');
const useSSL = !isLocalDB; // Enable SSL for remote databases (Supabase)

const knexConfig = {
  client: 'pg',
  connection: process.env.DATABASE_URL 
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: useSSL ? { rejectUnauthorized: false } : false,
      }
    : {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 5433,
      user: process.env.DB_USER || 'user',
      password: process.env.DB_PASSWORD || 'password',
      database: process.env.DB_NAME || 'katims',
      ssl: false,
    },
  migrations: {
    directory: isDev ? './dist/migrations' : './migrations',
    extension: 'js',
  },
  seeds: {
    directory: './seeds',
    extension: 'cjs',
  },
  pool: {
    min: 2,
    max: 10,
  },
};

module.exports = {
  development: knexConfig,
  production: knexConfig,
};
