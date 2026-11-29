const crypto = require('crypto');
const db = require('../db');

async function createAuthHandoff(userId) {
  const code = crypto.randomBytes(32).toString('base64url');
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');
  await db.query(
    `DELETE FROM auth_handoffs WHERE expires_at < NOW() OR consumed_at < NOW() - INTERVAL '1 day'`
  );
  await db.query(
    `INSERT INTO auth_handoffs (code_hash, user_id, expires_at)
     VALUES ($1,$2,NOW() + INTERVAL '2 minutes')`,
    [codeHash, userId]
  );
  return code;
}

module.exports = { createAuthHandoff };
