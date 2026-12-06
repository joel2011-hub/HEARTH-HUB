import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Static & structural security rule verification matching security_spec.md invariants
test('firestore.rules includes default-deny catch-all and rules_version 2', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules isolates staff from all financial and receipt collections', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  for (const col of ['transactions', 'receipts', 'receiptAssets', 'learnedMatches', 'budgets', 'recurringPayments', 'savingsGoals']) {
    assert.match(rules, new RegExp(`match \\/${col}\\/`), `Missing match block for ${col}`);
  }
  assert.match(rules, /!isStaff\(householdId\)\s*\|\|\s*incoming\(\)\.isFinancial == false/);
  assert.match(rules, /isStaff\(householdId\) && existing\(\)\.targetRole == 'all'/);
});

test('firestore.rules enforces email verification, path ID validation, taxonomy policy, and request.time timestamps', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /isValidId\(/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /function userEmailLower\(\)/);
  assert.match(rules, /inviteDoc\(data\.invitedBy\)\.email\.lower\(\) == userEmailLower\(\)/);
  assert.match(rules, /data\.status in \['active', 'invited', 'suspended'\]/);
  assert.match(rules, /existing\(\)\.invitedBy == request\.auth\.uid/);
  assert.match(rules, /existing\(\)\.status == 'invited' && existing\(\)\.email\.lower\(\) == userEmailLower\(\)/);
  assert.match(rules, /!\(data\.name\.lower\(\) in \['market', 'supermarket'\]\)/);
  assert.match(rules, /!\(data\.category\.lower\(\) in \['market', 'supermarket'\]\)/);
});
