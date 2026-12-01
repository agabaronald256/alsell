const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');
const finishAuction = require('../services/finishAuction');

const validId = (value) => Number.isInteger(Number(value)) && Number(value) > 0;
const validPrice = (value) => Number.isFinite(Number(value)) && Number(value) > 0;

async function getAuction(auctionId) {
  const result = await db.query(
    `SELECT a.*,
      (SELECT COUNT(*) FROM bids WHERE auction_id=a.id) AS bid_count,
      (SELECT u.username FROM bids b JOIN users u ON u.id=b.bidder_id
       WHERE b.auction_id=a.id ORDER BY b.amount DESC, b.created_at ASC LIMIT 1) AS top_bidder
     FROM auctions a WHERE a.id=$1`,
    [auctionId]
  );
  return result.rows[0] || null;
}

// Get auction for a listing
router.get('/listing/:listing_id', async (req, res) => {
  if (!validId(req.params.listing_id)) return res.status(400).json({ error: 'Invalid listing id' });
  try {
    const result = await db.query(
      `SELECT a.*,
        (SELECT COUNT(*) FROM bids WHERE auction_id=a.id) as bid_count,
        (SELECT u.username FROM bids b LEFT JOIN users u ON b.bidder_id=u.id
         WHERE b.auction_id=a.id ORDER BY b.amount DESC LIMIT 1) as top_bidder
       FROM auctions a WHERE a.listing_id=$1`,
      [Number(req.params.listing_id)]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'No auction found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get one auction, including current bidding state.
router.get('/:auction_id', async (req, res) => {
  if (!validId(req.params.auction_id)) return res.status(400).json({ error: 'Invalid auction id' });
  try {
    const auction = await getAuction(Number(req.params.auction_id));
    if (!auction) return res.status(404).json({ error: 'Auction not found' });
    res.json(auction);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load auction' });
  }
});

// Get all bids for an auction
router.get('/:auction_id/bids', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT b.*, u.username as bidder_name
       FROM bids b LEFT JOIN users u ON b.bidder_id=u.id
       WHERE b.auction_id=$1 ORDER BY b.amount DESC`,
      [req.params.auction_id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create auction listing
router.post('/', auth, async (req, res) => {
  const { title, description, category, condition, location, latitude, longitude, photos,
          starting_price, reserve_price, duration_hours } = req.body;
  const listingStatus = req.body?.status ?? 'active';
  const startingPrice = Number(starting_price);
  const reservePrice = reserve_price === '' || reserve_price == null ? null : Number(reserve_price);
  const duration = Number(duration_hours);
  const validConditions = ['Brand new', 'Like new', 'Used', 'For parts'];
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 120 || !validPrice(startingPrice))
    return res.status(400).json({ error: 'A title up to 120 characters and a positive starting price are required' });
  if (description !== undefined && (typeof description !== 'string' || description.length > 5000))
    return res.status(400).json({ error: 'Description must be 5000 characters or fewer' });
  if (typeof category !== 'string' || !category.trim() || category.trim().length > 80 ||
      typeof location !== 'string' || !location.trim() || location.trim().length > 120)
    return res.status(400).json({ error: 'A category and location are required' });
  if (!validConditions.includes(condition))
    return res.status(400).json({ error: 'Choose a valid item condition' });
  if (!['active', 'pending', 'draft'].includes(listingStatus))
    return res.status(400).json({ error: 'Choose Publish now, Submit for review or Save as draft' });
  if (reservePrice !== null && (!validPrice(reservePrice) || reservePrice < startingPrice))
    return res.status(400).json({ error: 'Reserve price must be at least the starting price' });
  if (![1, 6, 12, 24, 48, 72, 168].includes(duration))
    return res.status(400).json({ error: 'Choose a valid auction duration' });
  if (!Array.isArray(photos) || photos.length > 10 || photos.some(photo => typeof photo !== 'string'))
    return res.status(400).json({ error: 'An auction can include up to 10 photos' });
  const hasCoordinates = latitude !== undefined && latitude !== null || longitude !== undefined && longitude !== null;
  if (hasCoordinates && (!Number.isFinite(Number(latitude)) || Number(latitude) < -90 || Number(latitude) > 90 ||
      !Number.isFinite(Number(longitude)) || Number(longitude) < -180 || Number(longitude) > 180))
    return res.status(400).json({ error: 'Location coordinates are invalid' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const listing = await client.query(
      `INSERT INTO listings (user_id, title, description, category, condition, location, latitude, longitude, photos, price, status, is_auction)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true) RETURNING *`,
      [req.user.id, title.trim(), description?.trim() || '', category.trim(), condition, location.trim(), latitude ?? null, longitude ?? null, photos, startingPrice, listingStatus]
    );
    const ends_at = new Date(Date.now() + duration * 60 * 60 * 1000);
    const auction = await client.query(
      `INSERT INTO auctions (listing_id, starting_price, reserve_price, current_price, ends_at, status)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [listing.rows[0].id, startingPrice, reservePrice, startingPrice, ends_at, listingStatus]
    );
    await client.query('COMMIT');
    res.status(201).json({ listing: listing.rows[0], auction: auction.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Place a bid
router.post('/:auction_id/bid', auth, async (req, res) => {
  const amount = Number(req.body?.amount);
  if (!validId(req.params.auction_id) || !validPrice(amount))
    return res.status(400).json({ error: 'A valid auction and positive bid amount are required' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const auction = await client.query('SELECT * FROM auctions WHERE id=$1 FOR UPDATE', [Number(req.params.auction_id)]);
    if (!auction.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Auction not found' }); }
    const a = auction.rows[0];
    if (a.status !== 'active') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Auction is not active' }); }
    if (new Date() >= new Date(a.ends_at)) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Auction has ended' }); }
    if (amount <= Number(a.current_price)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `Bid must be higher than current price of UGX ${Number(a.current_price).toLocaleString()}` });
    }

    const listing = await client.query('SELECT user_id FROM listings WHERE id=$1 FOR UPDATE', [a.listing_id]);
    if (!listing.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Listing not found' }); }
    if (String(listing.rows[0].user_id) === String(req.user.id)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Cannot bid on your own listing' });
    }

    await client.query(
      'INSERT INTO bids (auction_id, bidder_id, amount) VALUES ($1,$2,$3)',
      [a.id, req.user.id, amount]
    );
    const updated = await client.query(
      'UPDATE auctions SET current_price=$1 WHERE id=$2 RETURNING *',
      [amount, a.id]
    );
    await client.query('UPDATE listings SET price=$1 WHERE id=$2', [amount, a.listing_id]);

    // Notify seller
    await client.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'new_bid', $2)`,
      [listing.rows[0].user_id, `New bid of UGX ${Number(amount).toLocaleString()} on your auction`]
    );

    await client.query('COMMIT');
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to place bid' });
  } finally {
    client.release();
  }
});

// End auction (called automatically or manually)
router.patch('/:auction_id/end', auth, async (req, res) => {
  if (!validId(req.params.auction_id)) return res.status(400).json({ error: 'Invalid auction id' });
  try { res.json(await finishAuction(Number(req.params.auction_id), { actorId: req.user.id })); }
  catch (err) { res.status(err.status || 500).json({ error: err.status ? err.message : 'Unable to end auction' }); }
});

module.exports = router;
