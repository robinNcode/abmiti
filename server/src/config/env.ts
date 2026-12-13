import dotenv from 'dotenv';
import path from 'path';

// Load .env only if it exists. CloudLinux/cPanel environment variables
// will override values from .env.
const envFile = process.env.NODE_ENV === 'production' ? '.env.production' : '.env';
dotenv.config({
  path: path.resolve(process.cwd(), envFile),
});

type DbProvider = 'mongodb' | 'mysql';
type NodeEnv = 'development' | 'production' | 'test';

/**
 * Returns a required environment variable.
 *
 * @throws Error if the variable is missing or empty.
 */
function required(key: string): string {
  const value = process.env[key]?.trim();

  if (key === 'MYSQL_PASSWORD') {
    return value ?? '';
  }

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

/**
 * Returns an optional environment variable.
 */
function optional(key: string, fallback = ''): string {
  const value = process.env[key]?.trim();
  return value === undefined || value === '' ? fallback : value;
}

/**
 * Determines the configured database provider.
 *
 * Defaults to MySQL instead of MongoDB since that's your current deployment.
 */
function getDbProvider(): DbProvider {
  const provider = optional('DB_PROVIDER', 'mysql').toLowerCase();

  if (provider !== 'mysql' && provider !== 'mongodb') {
    throw new Error(
      `Invalid DB_PROVIDER "${provider}". Expected "mysql" or "mongodb".`
    );
  }

  return provider as DbProvider;
}

const DB_PROVIDER = getDbProvider();
const DATA_ENCRYPTION_KEY = required('DATA_ENCRYPTION_KEY');

if (Buffer.from(DATA_ENCRYPTION_KEY, 'base64').toString('base64') !== DATA_ENCRYPTION_KEY ||
    Buffer.from(DATA_ENCRYPTION_KEY, 'base64').length !== 32) {
  throw new Error('DATA_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
}

export const env = {
  NODE_ENV: optional('NODE_ENV', 'development') as NodeEnv,
  HOST: optional('HOST', 'localhost'),
  PORT: Number(optional('PORT', '5000')),
  API_PREFIX: optional('API_PREFIX', '/api/v1'),

  DB_PROVIDER,

  // MongoDB
  MONGO_URI:
    DB_PROVIDER === 'mongodb'
      ? required('MONGO_URI')
      : optional('MONGO_URI'),

  // MySQL
  MYSQL_HOST:
    DB_PROVIDER === 'mysql'
      ? required('MYSQL_HOST')
      : optional('MYSQL_HOST'),

  MYSQL_PORT: Number(optional('MYSQL_PORT', '3306')),

  MYSQL_USER:
    DB_PROVIDER === 'mysql'
      ? required('MYSQL_USER')
      : optional('MYSQL_USER'),

  MYSQL_PASSWORD:
    DB_PROVIDER === 'mysql'
      ? required('MYSQL_PASSWORD')
      : optional('MYSQL_PASSWORD'),

  MYSQL_DATABASE:
    DB_PROVIDER === 'mysql'
      ? required('MYSQL_DATABASE')
      : optional('MYSQL_DATABASE'),

  // JWT
  JWT_SECRET: required('JWT_SECRET'),
  JWT_EXPIRES_IN: optional('JWT_EXPIRES_IN', '7d'),
  JWT_REFRESH_SECRET: required('JWT_REFRESH_SECRET'),
  JWT_REFRESH_EXPIRES_IN: optional('JWT_REFRESH_EXPIRES_IN', '30d'),
  DATA_ENCRYPTION_KEY,

  // CORS — comma-separated list of allowed origins (no trailing slashes, no paths)
  // Keep backward compatibility with the older CLIENT_URL naming used in older deployments.
  CLIENT_URLS: optional(
    'CLIENT_URLS',
    optional(
      'CLIENT_URL',
      'http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173,http://127.0.0.1:4173,https://robin.adovasoft.com,https://www.robin.adovasoft.com'
    )
  )
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean),

  // Rate Limiting
  RATE_LIMIT_MAX: Number(optional('RATE_LIMIT_MAX', '100')),

  // Google OAuth 2.0
  GOOGLE_CLIENT_ID: optional('GOOGLE_CLIENT_ID'),
  GOOGLE_CLIENT_SECRET: optional('GOOGLE_CLIENT_SECRET'),
  GOOGLE_CALLBACK_URL: optional('GOOGLE_CALLBACK_URL', 'http://localhost:5000/api/v1/auth/google/callback'),
  GOOGLE_FRONTEND_CALLBACK_URL: optional('GOOGLE_FRONTEND_CALLBACK_URL', 'http://localhost:5173/abmiti/auth/google/callback'),
  SSLCOMMERZ_STORE_ID: optional('SSLCOMMERZ_STORE_ID'),
  SSLCOMMERZ_STORE_PASSWORD: optional('SSLCOMMERZ_STORE_PASSWORD'),
  SSLCOMMERZ_SANDBOX: optional('SSLCOMMERZ_SANDBOX', 'true') === 'true',

  // Accounting V2
  ACCOUNTING_V2: optional('ACCOUNTING_V2', 'false') === 'true',
  TRANSFER_MATCH_WINDOW_HOURS: Number(optional('TRANSFER_MATCH_WINDOW_HOURS', '24')),
} as const;
