const fs = require('fs');
const path = require('path');
const db = require('../db');

async function migrate() {
  try {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'migrate.sql'), 'utf8');
    await db.query(sql);
    console.log('AlSell database schema is up to date.');
  } catch (err) {
    console.error('Database migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

migrate();
