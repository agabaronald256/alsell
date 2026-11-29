const db = require('../db');
const finishAuction = require('../services/finishAuction');

const endExpiredAuctions = async () => {
  try {
    const expired = await db.query(
      `SELECT id FROM auctions WHERE status='active' AND ends_at <= NOW() ORDER BY ends_at ASC`
    );
    for (const row of expired.rows) {
      try {
        await finishAuction(row.id, { requireExpired: true });
      } catch (err) {
        if (err.status !== 409) console.error(`Auction ${row.id} end error:`, err.message);
      }
    }
  } catch (err) {
    console.error('End auctions job error:', err.message);
  }
};

module.exports = endExpiredAuctions;
