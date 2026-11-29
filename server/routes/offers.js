const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

const validId = (value) => Number.isInteger(Number(value)) && Number(value) > 0;
const validAmount = (value) => Number.isFinite(Number(value)) && Number(value) > 0;

async function lockedOffer(client, id) {
  const result = await client.query(
    `SELECT o.*, l.user_id AS seller_id, COALESCE(b.title, l.title) AS listing_title
     FROM offers o JOIN listings l ON l.id=o.listing_id
     LEFT JOIN bundles b ON b.id=o.bundle_id
     WHERE o.id=$1 FOR UPDATE OF o`,
    [id]
  );
  return result.rows[0] || null;
}

async function lockOfferAndListing(client, id) {
  const reference = await client.query('SELECT listing_id, bundle_id FROM offers WHERE id=$1', [id]);
  if (!reference.rows.length) return null;
  let bundle = null;
  if (reference.rows[0].bundle_id) {
    const bundleResult = await client.query(
      'SELECT * FROM bundles WHERE id=$1 FOR UPDATE', [reference.rows[0].bundle_id]
    );
    bundle = bundleResult.rows[0] || null;
  }
  const ids = reference.rows[0].bundle_id
    ? (await client.query('SELECT listing_id FROM bundle_items WHERE bundle_id=$1 ORDER BY listing_id', [reference.rows[0].bundle_id])).rows.map(row => row.listing_id)
    : [reference.rows[0].listing_id];
  const listingResult = await client.query(
    'SELECT * FROM listings WHERE id=ANY($1) ORDER BY id FOR UPDATE', [ids]
  );
  const offer = await lockedOffer(client, id);
  return offer ? { offer, listings: listingResult.rows, listing: listingResult.rows[0] || null, bundle } : null;
}

async function acceptOffer(client, offer, listings) {
  const listingIds = listings.map(listing => listing.id);
  if (listings.length === 0 || listings.some(listing => listing.status !== 'active')) {
    const error = new Error('This listing is no longer available');
    error.status = 409;
    throw error;
  }
  const result = await client.query(
    `UPDATE offers SET status='accepted', updated_at=NOW() WHERE id=$1 RETURNING *`,
    [offer.id]
  );
  await client.query(`UPDATE listings SET status='reserved' WHERE id=ANY($1)`, [listingIds]);

  const otherOffers = await client.query(
    `UPDATE offers SET status='declined', updated_at=NOW()
     WHERE id<>$2 AND status IN ('pending','countered')
       AND (listing_id=ANY($1) OR bundle_id IN (
         SELECT bi.bundle_id FROM bundle_items bi WHERE bi.listing_id=ANY($1)
       ))
     RETURNING buyer_id`,
    [listingIds, offer.id]
  );
  for (const other of otherOffers.rows) {
    await client.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_declined', $2)`,
      [other.buyer_id, `The listing or bundle "${offer.listing_title}" is no longer available.`]
    );
  }
  await client.query(
    `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_accepted', $2)`,
    [offer.buyer_id, `Your offer on "${offer.listing_title}" was accepted. Contact the seller to arrange payment and pickup or delivery.`]
  );
  return result.rows[0];
}

// Make an offer on an active fixed-price listing.
router.post('/', auth, async (req, res) => {
  const listingId = Number(req.body?.listing_id);
  const amount = Number(req.body?.amount);
  if (!validId(listingId) || !validAmount(amount))
    return res.status(400).json({ error: 'A valid listing_id and positive amount are required' });

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const listingResult = await client.query(
      'SELECT * FROM listings WHERE id=$1 FOR UPDATE', [listingId]
    );
    if (!listingResult.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Listing not found' });
    }
    const listing = listingResult.rows[0];
    if (String(listing.user_id) === String(req.user.id)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Cannot make an offer on your own listing' });
    }
    if (listing.status !== 'active' || listing.is_auction) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This listing is not accepting offers' });
    }

    const existing = await client.query(
      `SELECT id FROM offers WHERE listing_id=$1 AND buyer_id=$2
       AND status IN ('pending','countered','accepted') LIMIT 1`,
      [listingId, req.user.id]
    );
    if (existing.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'You already have an active offer for this listing' });
    }

    const result = await client.query(
      `INSERT INTO offers (listing_id, buyer_id, amount) VALUES ($1,$2,$3) RETURNING *`,
      [listingId, req.user.id, amount]
    );
    await client.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'new_offer', $2)`,
      [listing.user_id, `New offer of UGX ${amount.toLocaleString()} on "${listing.title}"`]
    );
    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to create offer' });
  } finally {
    client.release();
  }
});

// Get all offers for the current user.
router.get('/mine', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT o.*,
        l.category, l.user_id AS seller_id,
        u.username AS buyer_name,
        COALESCE(b.title, l.title) AS listing_title,
        COALESCE(b.bundle_price, l.price) AS listing_price,
        b.id AS bundle_id
       FROM offers o
       JOIN listings l ON o.listing_id=l.id
       JOIN users u ON o.buyer_id=u.id
       LEFT JOIN bundles b ON b.id=o.bundle_id
       WHERE o.buyer_id=$1 OR l.user_id=$1
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load offers' });
  }
});

// Get a single offer, visible only to its buyer or seller.
router.get('/:id', auth, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid offer id' });
  try {
    const result = await db.query(
      `SELECT o.*, COALESCE(b.title,l.title) AS listing_title,
        COALESCE(b.bundle_price,l.price) AS listing_price,
        l.category, l.user_id AS seller_id, u.username AS buyer_name,
        b.id AS bundle_id
       FROM offers o JOIN listings l ON l.id=o.listing_id
       LEFT JOIN bundles b ON b.id=o.bundle_id
       JOIN users u ON u.id=o.buyer_id WHERE o.id=$1`,
      [Number(req.params.id)]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Offer not found' });
    const offer = result.rows[0];
    if (String(offer.buyer_id) !== String(req.user.id) && String(offer.seller_id) !== String(req.user.id))
      return res.status(403).json({ error: 'Access denied' });
    res.json(offer);
  } catch (err) {
    res.status(500).json({ error: 'Unable to load offer' });
  }
});

// Seller accepts a buyer's original offer.
router.patch('/:id/accept', auth, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid offer id' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const state = await lockOfferAndListing(client, Number(req.params.id));
    if (!state) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Offer not found' }); }
    const { offer, listings, bundle } = state;
    if (String(offer.seller_id) !== String(req.user.id)) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Only the seller can accept this offer' }); }
    if (offer.status !== 'pending') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This offer is no longer pending' }); }
    if (offer.bundle_id && bundle?.status !== 'active') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This bundle is no longer available' }); }
    if (listings.length === 0 || listings.some(listing => listing.status !== 'active')) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This listing is no longer available' }); }
    const accepted = await acceptOffer(client, offer, listings);
    await client.query('COMMIT');
    res.json(accepted);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to accept offer' });
  } finally {
    client.release();
  }
});

// Seller declines a pending offer.
router.patch('/:id/decline', auth, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid offer id' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const state = await lockOfferAndListing(client, Number(req.params.id));
    if (!state) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Offer not found' }); }
    const { offer } = state;
    if (String(offer.seller_id) !== String(req.user.id)) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Only the seller can decline this offer' }); }
    if (offer.status !== 'pending') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This offer is no longer pending' }); }
    const result = await client.query(
      `UPDATE offers SET status='declined', updated_at=NOW() WHERE id=$1 RETURNING *`, [offer.id]
    );
    await client.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_declined', $2)`,
      [offer.buyer_id, `Your offer on "${offer.listing_title}" was declined.`]
    );
    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to decline offer' });
  } finally {
    client.release();
  }
});

// Seller proposes a counter amount; the buyer must accept or reject it.
router.patch('/:id/counter', auth, async (req, res) => {
  const amount = Number(req.body?.amount);
  if (!validId(req.params.id) || !validAmount(amount))
    return res.status(400).json({ error: 'A valid offer id and positive counter amount are required' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const state = await lockOfferAndListing(client, Number(req.params.id));
    if (!state) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Offer not found' }); }
    const { offer, listings, bundle } = state;
    if (String(offer.seller_id) !== String(req.user.id)) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Only the seller can counter this offer' }); }
    if (offer.status !== 'pending') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Only pending offers can be countered' }); }
    if (offer.bundle_id && bundle?.status !== 'active') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This bundle is no longer available' }); }
    if (listings.length === 0 || listings.some(listing => listing.status !== 'active')) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This listing is no longer available' }); }
    const result = await client.query(
      `UPDATE offers SET amount=$1, status='countered', updated_at=NOW() WHERE id=$2 RETURNING *`,
      [amount, offer.id]
    );
    await client.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_countered', $2)`,
      [offer.buyer_id, `Seller countered your offer on "${offer.listing_title}" with UGX ${amount.toLocaleString()}`]
    );
    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to counter offer' });
  } finally {
    client.release();
  }
});

// Buyer accepts the seller's counter offer.
router.patch('/:id/accept-counter', auth, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid offer id' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const state = await lockOfferAndListing(client, Number(req.params.id));
    if (!state) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Offer not found' }); }
    const { offer, listings, bundle } = state;
    if (String(offer.buyer_id) !== String(req.user.id)) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Only the buyer can accept this counter' }); }
    if (offer.status !== 'countered') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'There is no pending counter offer' }); }
    if (offer.bundle_id && bundle?.status !== 'active') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This bundle is no longer available' }); }
    if (listings.length === 0 || listings.some(listing => listing.status !== 'active')) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This listing is no longer available' }); }
    const accepted = await acceptOffer(client, offer, listings);
    await client.query('COMMIT');
    res.json(accepted);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to accept counter offer' });
  } finally {
    client.release();
  }
});

// Buyer rejects a seller counter offer.
router.patch('/:id/decline-counter', auth, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ error: 'Invalid offer id' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const state = await lockOfferAndListing(client, Number(req.params.id));
    if (!state) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Offer not found' }); }
    const { offer } = state;
    if (String(offer.buyer_id) !== String(req.user.id)) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Only the buyer can reject this counter' }); }
    if (offer.status !== 'countered') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'There is no pending counter offer' }); }
    const result = await client.query(
      `UPDATE offers SET status='declined', updated_at=NOW() WHERE id=$1 RETURNING *`, [offer.id]
    );
    await client.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_declined', $2)`,
      [offer.seller_id, `The buyer declined your counter offer on "${offer.listing_title}".`]
    );
    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to reject counter offer' });
  } finally {
    client.release();
  }
});

module.exports = router;
