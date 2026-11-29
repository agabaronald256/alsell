const db = require('../db');

async function finishAuction(auctionId, { actorId = null, requireExpired = false } = {}) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const auctionResult = await client.query(
      'SELECT * FROM auctions WHERE id=$1 FOR UPDATE',
      [auctionId]
    );
    if (!auctionResult.rows.length) {
      const error = new Error('Auction not found');
      error.status = 404;
      throw error;
    }
    const auction = auctionResult.rows[0];
    const listingResult = await client.query(
      'SELECT * FROM listings WHERE id=$1 FOR UPDATE',
      [auction.listing_id]
    );
    const listing = listingResult.rows[0];
    if (!listing) {
      const error = new Error('Listing not found');
      error.status = 404;
      throw error;
    }
    if (actorId !== null && String(listing.user_id) !== String(actorId)) {
      const error = new Error('Only the seller can end this auction');
      error.status = 403;
      throw error;
    }
    if (auction.status !== 'active') {
      const error = new Error('Auction has already ended');
      error.status = 409;
      throw error;
    }
    if (requireExpired && new Date(auction.ends_at) > new Date()) {
      const error = new Error('Auction has not ended yet');
      error.status = 409;
      throw error;
    }

    const topBid = await client.query(
      'SELECT * FROM bids WHERE auction_id=$1 ORDER BY amount DESC, created_at ASC LIMIT 1',
      [auction.id]
    );
    const winnerBid = topBid.rows[0] &&
      (!auction.reserve_price || Number(topBid.rows[0].amount) >= Number(auction.reserve_price))
      ? topBid.rows[0]
      : null;
    const winnerId = winnerBid?.bidder_id || null;

    const updatedAuction = await client.query(
      'UPDATE auctions SET status=$1, winner_id=$2 WHERE id=$3 RETURNING *',
      ['ended', winnerId, auction.id]
    );
    await client.query(
      'UPDATE listings SET status=$1, is_auction=$2, price=$3 WHERE id=$4',
      [winnerId ? 'reserved' : 'active', false, winnerId ? winnerBid.amount : (auction.reserve_price || auction.starting_price), auction.listing_id]
    );

    if (winnerId) {
      // Give the winner and seller a normal deal thread to coordinate offline payment and handover.
      await client.query(
        `INSERT INTO offers (listing_id, buyer_id, amount, status, created_at, updated_at)
         VALUES ($1,$2,$3,'accepted',NOW(),NOW())`,
        [auction.listing_id, winnerId, winnerBid.amount]
      );
      await client.query(
        "INSERT INTO notifications (user_id, type, message) VALUES ($1, 'auction_won', $2)",
        [winnerId, 'You won "' + listing.title + '" at UGX ' + Number(winnerBid.amount).toLocaleString() + '. Message the seller to arrange payment and pickup or delivery. The seller will mark the deal complete after handover.']
      );
      await client.query(
        "INSERT INTO notifications (user_id, type, message) VALUES ($1, 'auction_ended', $2)",
        [listing.user_id, 'Your auction for "' + listing.title + '" ended with a winning bid of UGX ' + Number(winnerBid.amount).toLocaleString() + '.']
      );
    } else {
      await client.query(
        "INSERT INTO notifications (user_id, type, message) VALUES ($1, 'auction_ended', $2)",
        [listing.user_id, 'Your auction for "' + listing.title + '" ended without a sale. The listing is back in fixed-price mode; review its price before buyers make offers.']
      );
    }

    await client.query('COMMIT');
    return updatedAuction.rows[0];
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = finishAuction;
