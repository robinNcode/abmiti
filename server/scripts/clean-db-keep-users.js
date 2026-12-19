/**
 * Cleans all application data from MySQL or MongoDB while preserving `users` (and `schema_migrations`).
 * Usage: node scripts/clean-db-keep-users.js --confirm
 */
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
for (const envFile of [path.join(rootDir, '.env'), path.join(rootDir, '.env.production')]) {
  if (!fs.existsSync(envFile)) continue;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

if (!process.argv.includes('--confirm')) {
  console.error('Refusing to clean database without --confirm flag.');
  console.error('Run: npm run db:clean-keep-users -- --confirm');
  process.exit(1);
}

const dbProvider = (process.env.DB_PROVIDER || 'mysql').toLowerCase();

const TABLES_TO_CLEAN = [
  'journal_lines',
  'journal_entries',
  'periods',
  'source_events',
  'recurring_income_rules',
  'ledger_accounts',
  'budget_sub_items',
  'budget_line_categories',
  'budget_lines',
  'budgets',
  'entries',
  'payables',
  'receivables',
  'accounts',
  'categories',
  'mcp_tokens',
  'notifications',
  'payments',
  'subscriptions',
  'contact_messages',
  'blog_posts',
  'site_config',
];

async function cleanMySQL() {
  const mysql = require('mysql2/promise');
  const conn = await mysql.createConnection({
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE,
  });

  try {
    await conn.execute('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES_TO_CLEAN) {
      try {
        const [res] = await conn.execute(`DELETE FROM \`${table}\``);
        console.log(`cleaned mysql.${table}: ${res.affectedRows} row(s)`);
      } catch (err) {
        if (err && err.code === 'ER_NO_SUCH_TABLE') {
          console.log(`skip mysql.${table} (table does not exist)`);
        } else {
          throw err;
        }
      }
    }
    await conn.execute('SET FOREIGN_KEY_CHECKS = 1');
    console.log('Done. `users` and `schema_migrations` preserved.');
  } finally {
    await conn.end();
  }
}

async function cleanMongo() {
  const mongoose = require('mongoose');
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/abmiti');
  try {
    const db = mongoose.connection.db;
    const cols = await db.listCollections().toArray();
    for (const col of cols) {
      if (col.name === 'users' || col.name === 'schema_migrations') continue;
      const res = await db.collection(col.name).deleteMany({});
      console.log(`cleaned mongo.${col.name}: ${res.deletedCount} doc(s)`);
    }
    console.log('Done. `users` collection preserved.');
  } finally {
    await mongoose.disconnect();
  }
}

(dbProvider === 'mongodb' ? cleanMongo() : cleanMySQL()).catch((err) => {
  console.error(err);
  process.exit(1);
});
