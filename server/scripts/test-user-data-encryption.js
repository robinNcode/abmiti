const assert = require('assert/strict');

// Set the required environment before loading the compiled config module.
process.env.NODE_ENV = 'test';
process.env.DB_PROVIDER = 'mysql';
process.env.DATA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'encryption-test-jwt-secret';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'encryption-test-refresh-secret';
process.env.MYSQL_HOST = process.env.MYSQL_HOST || 'localhost';
process.env.MYSQL_USER = process.env.MYSQL_USER || 'test';
process.env.MYSQL_PASSWORD = process.env.MYSQL_PASSWORD || '';
process.env.MYSQL_DATABASE = process.env.MYSQL_DATABASE || 'test';

const {
  encryptUserValue,
  decryptUserValue,
  userDataLookupHash,
  transformUserData,
} = require('../dist/shared/utils/userDataEncryption');

const PREFIX = 'abmiti:v1:';
const userId = 'user-one';
const otherUserId = 'user-two';
let passed = 0;

function check(label, callback) {
  try {
    callback();
    console.log(`  ✓ ${label}`);
    passed += 1;
  } catch (error) {
    console.error(`  ✗ ${label}`);
    throw error;
  }
}

console.log('\n[1] AES-256-GCM round trip');
check('encrypts with the versioned prefix', () => {
  const value = encryptUserValue(userId, 'Rahim Uddin');
  assert.ok(value.startsWith(PREFIX));
  assert.ok(!value.includes('Rahim Uddin'));
});

check('decrypts back to the original text', () => {
  const plaintext = 'রহিম উদ্দিন <rahim@example.com> 📦';
  assert.equal(decryptUserValue(userId, encryptUserValue(userId, plaintext)), plaintext);
});

check('re-encryption is idempotent', () => {
  const value = encryptUserValue(userId, 'Home Rent');
  assert.equal(encryptUserValue(userId, value), value);
});

check('legacy plaintext passes through unchanged', () => {
  assert.equal(decryptUserValue(userId, 'legacy plaintext'), 'legacy plaintext');
});

console.log('\n[2] Per-user key isolation and tamper detection');
check('the same text produces different ciphertext for different users', () => {
  assert.notEqual(
    encryptUserValue(userId, 'Groceries'),
    encryptUserValue(otherUserId, 'Groceries'),
  );
});

check('another user cannot decrypt the value', () => {
  const value = encryptUserValue(userId, 'Private note');
  assert.throws(() => decryptUserValue(otherUserId, value));
});

check('tampered ciphertext is rejected', () => {
  const value = encryptUserValue(userId, 'Private note');
  const parts = value.slice(PREFIX.length).split(':');
  const data = parts[2];
  parts[2] = `${data[0] === 'A' ? 'B' : 'A'}${data.slice(1)}`;
  assert.throws(() => decryptUserValue(userId, `${PREFIX}${parts.join(':')}`));
});

console.log('\n[3] Category lookup hashes');
check('lookup hashes ignore case and surrounding whitespace', () => {
  assert.equal(
    userDataLookupHash(userId, '  Food  '),
    userDataLookupHash(userId, 'food'),
  );
});

check('lookup hashes are scoped per user', () => {
  assert.notEqual(
    userDataLookupHash(userId, 'Food'),
    userDataLookupHash(otherUserId, 'Food'),
  );
});

check('lookup hashes accept encrypted values', () => {
  assert.equal(
    userDataLookupHash(userId, encryptUserValue(userId, 'Food')),
    userDataLookupHash(userId, 'food'),
  );
});

console.log('\n[4] Recursive transform');
check('encrypts sensitive nested fields and leaves identifiers intact', () => {
  const date = new Date('2026-11-15T00:00:00.000Z');
  const objectId = { _bsontype: 'ObjectId', toString: () => '507f1f77bcf86cd799439011' };
  const source = {
    name: 'Alice',
    email: 'alice@example.com',
    avatar: '',
    accountNumber: '123456789',
    bankName: 'Test Bank',
    note: 'Monthly rent',
    label: 'Rent',
    amount: 2500,
    date,
    objectId,
    nested: { name: 'Nested', notes: 'Nested note' },
    items: [{ name: 'Item one', label: 'Quick item' }],
  };

  const encrypted = transformUserData(userId, source, true);
  assert.ok(encrypted.name.startsWith(PREFIX));
  assert.ok(encrypted.avatar.startsWith(PREFIX));
  assert.ok(encrypted.accountNumber.startsWith(PREFIX));
  assert.ok(encrypted.bankName.startsWith(PREFIX));
  assert.ok(encrypted.note.startsWith(PREFIX));
  assert.ok(encrypted.label.startsWith(PREFIX));
  assert.ok(encrypted.nested.name.startsWith(PREFIX));
  assert.ok(encrypted.nested.notes.startsWith(PREFIX));
  assert.ok(encrypted.items[0].name.startsWith(PREFIX));
  assert.ok(encrypted.items[0].label.startsWith(PREFIX));
  assert.equal(encrypted.email, source.email);
  assert.equal(encrypted.amount, source.amount);
  assert.equal(encrypted.date, date);
  assert.equal(encrypted.objectId, objectId);
});

check('decryption restores the original nested object', () => {
  const source = {
    name: 'Alice',
    email: 'alice@example.com',
    amount: 2500,
    date: new Date('2026-11-15T00:00:00.000Z'),
    nested: { name: 'Nested', notes: 'Nested note' },
    items: [{ name: 'Item one', label: 'Quick item' }],
  };

  const encrypted = transformUserData(userId, source, true);
  assert.deepEqual(transformUserData(userId, encrypted, false), source);
});

check('legacy plaintext remains readable inside nested objects', () => {
  const source = {
    name: 'Legacy user',
    email: 'legacy@example.com',
    items: [{ name: 'Legacy item', label: 'Legacy label' }],
  };

  assert.deepEqual(transformUserData(userId, source, false), source);
});

console.log(`\nResults: ${passed} checks passed.`);
