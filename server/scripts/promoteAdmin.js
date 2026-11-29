const db = require('../db');

async function promoteAdmin() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    console.error('Usage: node scripts/promoteAdmin.js <existing-account-email>');
    process.exitCode = 1;
    await db.end();
    return;
  }
  try {
    const result = await db.query(
      `UPDATE users SET role='superadmin', is_verified=true WHERE LOWER(email)=LOWER($1)
       RETURNING id, email, username`,
      [email]
    );
    if (!result.rows.length) {
      console.error('No account found for that email. Register the account first.');
      process.exitCode = 1;
      return;
    }
    console.log('Superadmin role granted to ' + result.rows[0].email + '.');
  } catch (err) {
    console.error('Unable to promote account:', err.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

promoteAdmin();
