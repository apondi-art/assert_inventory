// Runs in every test worker before test files import application code.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://iamrs:iamrs@localhost:5433/iamrs_test';
process.env.MFA_REQUIRED = process.env.MFA_REQUIRED ?? 'false';
process.env.SINGLE_SESSION = 'false';
process.env.SEED = 'none';
process.env.APP_URL = 'http://localhost:3000';
process.env.STORAGE_DRIVER = 'local';
process.env.STORAGE_LOCAL_DIR = '/tmp/iamrs-test-uploads';
process.env.LOG_LEVEL = 'silent';
