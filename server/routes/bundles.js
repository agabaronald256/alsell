const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Get all bundles
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT b.*, u.username as seller,
        (SELECT COUNT(*) FROM bundle_items bi WHERE bi.bundle_id=b.id) as item_count,
        (SELECT SUM(l.price) FROM bundle_items bi
         LEFT JOIN listings l ON bi.listing_id=l.id
         WHERE bi.bundle_id=b.id) as original_price
       FROM bundles b
       LEFT JOIN users u ON b.seller_id=u.id
       WHERE b.status='active'
         AND NOT EXISTS (
           SELECT 1 FROM bundle_items bi JOIN listings li ON li.id=bi.listing_id
           WHERE bi.bundle_id=b.id AND (li.status <> 'active' OR li.is_auction=true)
         )
       ORDER BY b.created_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single bundle with items
router.get('/:id(\\d+)', async (req, res) => {
  try {
    const bundle = await db.query(
      `SELECT b.*, u.username as seller
       FROM bundles b LEFT JOIN users u ON b.seller_id=u.id
      WHERE b.id=$1 AND b.status='active'
        AND NOT EXISTS (
          SELECT 1 FROM bundle_items bi JOIN listings li ON li.id=bi.listing_id
          WHERE bi.bundle_id=b.id AND (li.status <> 'active' OR li.is_auction=true)
        )`,
      [Number(req.params.id)]
    );
    if (!bundle.rows.length) return res.status(404).json({ error: 'Bundle not found' });

    const items = await db.query(
      `SELECT l.*, u.username as seller
       FROM bundle_items bi
       LEFT JOIN listings l ON bi.listing_id=l.id
       LEFT JOIN users u ON l.user_id=u.id
       WHERE bi.bundle_id=$1 AND l.status='active' AND l.is_auction=false`,
      [Number(req.params.id)]
    );

    res.json({ ...bundle.rows[0], items: items.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get my listings (for bundle creation)
router.get('/seller/listings', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, title, price, category, condition FROM listings
       WHERE user_id=$1 AND status='active' AND is_auction=false
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create bundle
router.post('/', auth, async (req, res) => {
  const { title, description, bundle_price, listing_ids } = req.body || {};
  const price = Number(bundle_price);
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 120 ||
      !Number.isFinite(price) || price <= 0 || !Array.isArray(listing_ids))
    return res.status(400).json({ error: 'A title, positive bundle price and listing ids are required' });
  if (typeof description !== 'undefined' && (typeof description !== 'string' || description.length > 2000))
    return res.status(400).json({ error: 'Bundle description must be 2000 characters or fewer' });
  if (listing_ids.length < 2 || listing_ids.length > 10 ||
      listing_ids.some(id => !Number.isInteger(Number(id)) || Number(id) < 1) ||
      new Set(listing_ids.map(Number)).size !== listing_ids.length)
    return res.status(400).json({ error: 'A bundle must contain 2 to 10 unique listings' });

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    // Verify all listings belong to this seller
    const check = await client.query(
      `SELECT id FROM listings WHERE id=ANY($1) AND user_id=$2 AND status='active' AND is_auction=false FOR UPDATE`,
      [listing_ids.map(Number), req.user.id]
    );
    if (check.rows.length !== listing_ids.length) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'All bundle listings must be active fixed-price listings you own' });
    }

    const original = await client.query(
      'SELECT COALESCE(SUM(price), 0) AS total FROM listings WHERE id=ANY($1)',
      [listing_ids.map(Number)]
    );
    if (price >= Number(original.rows[0].total)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Bundle price must be below the combined listing prices' });
    }

    const bundle = await client.query(
      `INSERT INTO bundles (seller_id, title, description, bundle_price)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [req.user.id, title.trim(), description?.trim() || '', price]
    );

    for (const listing_id of listing_ids) {
      await client.query(
        'INSERT INTO bundle_items (bundle_id, listing_id) VALUES ($1,$2)',
        [bundle.rows[0].id, Number(listing_id)]
      );
    }

    await client.query('COMMIT');
    res.status(201).json(bundle.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Make an offer for an entire bundle. The first item is the chat thread anchor.
router.post('/:id/offer', auth, async (req, res) => {
  if (!Number.isInteger(Number(req.params.id)) || Number(req.params.id) < 1)
    return res.status(400).json({ error: 'Invalid bundle id' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const bundleResult = await client.query(
      `SELECT * FROM bundles WHERE id=$1 FOR UPDATE`, [Number(req.params.id)]
    );
    if (!bundleResult.rows.length || bundleResult.rows[0].status !== 'active') {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Bundle not found or unavailable' });
    }
    const bundle = bundleResult.rows[0];
    if (String(bundle.seller_id) === String(req.user.id)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'You cannot make an offer on your own bundle' });
    }
    const items = await client.query(
      `SELECT l.id, l.status, l.is_auction FROM bundle_items bi
       JOIN listings l ON l.id=bi.listing_id
       WHERE bi.bundle_id=$1 ORDER BY l.id FOR UPDATE OF l`, [bundle.id]
    );
    if (items.rows.length < 2 || items.rows.some(item => item.status !== 'active' || item.is_auction)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'One or more items in this bundle are no longer available' });
    }
    const existing = await client.query(
      `SELECT id FROM offers WHERE bundle_id=$1 AND buyer_id=$2 AND status IN ('pending','countered','accepted')`,
      [bundle.id, req.user.id]
    );
    if (existing.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'You already have an active offer for this bundle' });
    }
    const result = await client.query(
      `INSERT INTO offers (listing_id, buyer_id, amount, bundle_id)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [items.rows[0].id, req.user.id, bundle.bundle_price, bundle.id]
    );
    await client.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'new_offer', $2)`,
      [bundle.seller_id, `A buyer offered UGX ${Number(bundle.bundle_price).toLocaleString()} for your bundle "${bundle.title}".`]
    );
    await client.query('COMMIT');
    res.status(201).json({ ...result.rows[0], listing_title: bundle.title, listing_price: bundle.bundle_price });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to send bundle offer' });
  } finally {
    client.release();
  }
});

// Delete bundle
router.delete('/:id', auth, async (req, res) => {
  if (!Number.isInteger(Number(req.params.id)) || Number(req.params.id) < 1)
    return res.status(400).json({ error: 'Invalid bundle id' });
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const bundle = await client.query('SELECT * FROM bundles WHERE id=$1 FOR UPDATE', [Number(req.params.id)]);
    if (!bundle.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Not found' }); }
    if (String(bundle.rows[0].seller_id) !== String(req.user.id)) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Forbidden' }); }
    const activeOffer = await client.query(
      `SELECT id FROM offers WHERE bundle_id=$1 AND status='accepted' LIMIT 1`, [Number(req.params.id)]
    );
    if (activeOffer.rows.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'A bundle with an accepted offer cannot be removed' }); }
    await client.query(`UPDATE bundles SET status='inactive' WHERE id=$1`, [Number(req.params.id)]);
    const pending = await client.query(
      `UPDATE offers SET status='declined', updated_at=NOW()
       WHERE bundle_id=$1 AND status IN ('pending','countered') RETURNING buyer_id`, [Number(req.params.id)]
    );
    for (const offer of pending.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_declined', $2)`,
        [offer.buyer_id, 'The seller removed the bundle you made an offer on.']
      );
    }
    await client.query('COMMIT');
    res.json({ message: 'Bundle removed' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to remove bundle' });
  } finally {
    client.release();
  }
});

module.exports = router;
