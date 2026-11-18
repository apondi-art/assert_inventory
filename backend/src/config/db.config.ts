import knex, { Knex } from 'knex';
import dotenv from 'dotenv';

dotenv.config();

// Detect if using local database (localhost/127.0.0.1) or remote (Supabase, etc.)
const dbUrl = process.env.DATABASE_URL || '';
const isLocalDB = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1');
const useSSL = !isLocalDB; // Enable SSL for remote databases (Supabase)

const db: Knex = knex({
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
  pool: {
    min: 2,
    max: 10,
  },
});

export default db;
