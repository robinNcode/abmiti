/**
 * Production initial seeder (idempotent).
 * Seeds:
 *   1. Public site defaults (title, subtitle, hero content)
 *   2. Admin Accounting V2 config (ledger heads template, source & category mappings, default salary rule)
 *   3. Default categories & V2 ledger accounts for existing non-admin users (optional)
 *
 * Requires `npm run build` first.
 * Usage: node scripts/seed-production-initial.js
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

async function main() {
  const { connectDB } = require('../dist/config/database');
  const { env } = require('../dist/config/env');
  const { adminService } = require('../dist/modules/admin/admin.service');
  const {
    accountingConfigService,
    getDefaultAccountingConfig,
  } = require('../dist/modules/accounting/services/accounting-config.service');
  const { createAutoPostingService } = require('../dist/modules/accounting/services/auto-posting.service');
  const { entryService } = require('../dist/modules/entry/entry.service');
  const { container } = require('../dist/container');

  await connectDB();

  // 1. Public site defaults
  await adminService.saveConfig({
    title: 'Abmiti',
    logo: '',
    subtitle: 'Your personal financial companion',
    content: {
      heroTitle: 'Money with clarity',
      heroSubtitle: 'Track income, budget wisely, and stay aligned with your values.',
      ctaPrimary: 'Start tracking',
      ctaSecondary: 'Learn more',
    },
  });
  console.log('Seeded site_config defaults.');

  // 2. Admin Accounting V2 config (ledger heads & mapping rules)
  await accountingConfigService.saveConfig(getDefaultAccountingConfig());
  console.log('Seeded Admin accounting_config (ledger heads & auto-posting rules).');

  // 3. Seed categories & V2 ledger accounts for existing non-admin users
  let userIds = [];
  if (env.DB_PROVIDER === 'mongodb') {
    const { User } = require('../dist/modules/auth/auth.model');
    const docs = await User.find({ userType: 'user' }).select('_id').lean();
    userIds = docs.map((d) => String(d._id));
  } else {
    const { getMySQLPool } = require('../dist/infrastructure/database/mysql/connection');
    const [rows] = await getMySQLPool().query("SELECT id FROM users WHERE user_type = 'user'");
    userIds = rows.map((r) => r.id);
  }

  const autoPosting = createAutoPostingService();
  for (const uid of userIds) {
    const existingCats = await container.categoryRepo.findByUser(uid);
    if (existingCats.length === 0) {
      await entryService.seedUserDefaults(uid);
    }
    await autoPosting.ensureUserConfigured(uid);
  }
  console.log(`Configured categories & V2 ledger heads for ${userIds.length} user(s).`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
