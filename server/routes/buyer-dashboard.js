const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Buyer overview
router.get('/overview', auth, async (req, res) => {
  try {
    const offers = await db.query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status='pending') as pending,
        COUNT(*) FILTER (WHERE status='accepted') as accepted,
        COUNT(*) FILTER (WHERE status='declined') as declined
      FROM offers WHERE buyer_id=$1
    `, [req.user.id]);

    const favourites = await db.query(
      'SELECT COUNT(*) as total FROM favourites WHERE user_id=$1',
      [req.user.id]
    );

    const bids = await db.query(`
      SELECT
        COUNT(*) as total,
        COUNT(DISTINCT a.id) FILTER (WHERE a.status='active') as active_auctions
      FROM bids b
      LEFT JOIN auctions a ON b.auction_id=a.id
      WHERE b.bidder_id=$1
    `, [req.user.id]);

    const reviews = await db.query(
      'SELECT COUNT(*) as total FROM reviews WHERE reviewer_id=$1',
      [req.user.id]
    );

    res.json({
      offers: offers.rows[0],
      favourites: favourites.rows[0],
      bids: bids.rows[0],
      reviews: reviews.rows[0],
    });
  } catch (err) {
    console.error('Buyer overview error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Buyer's offers
router.get('/offers', auth, async (req, res) => {
  const { status, page = 1, limit = 10 } = req.query;
  const offset = (page - 1) * limit;
  try {
    let where = ['o.buyer_id=$1'];
    const params = [req.user.id];
    if (status) { params.push(status); where.push(`o.status=$${params.length}`); }
    const countResult = await db.query(
      `SELECT COUNT(*) FROM offers o WHERE ${where.join(' AND ')}`, params
    );
    params.push(limit, offset);
    const result = await db.query(`
      SELECT o.*, COALESCE(b.title,l.title) as listing_title,
        COALESCE(b.bundle_price,l.price) as listing_price, b.id as bundle_id,
        l.photos as listing_photos, l.category, l.location,
        u.username as seller_name, u.rating_avg as seller_rating, u.is_verified as seller_verified
      FROM offers o
      LEFT JOIN listings l ON o.listing_id=l.id
      LEFT JOIN bundles b ON b.id=o.bundle_id
      LEFT JOIN users u ON l.user_id=u.id
      WHERE ${where.join(' AND ')}
      ORDER BY o.created_at DESC
      LIMIT $${params.length-1} OFFSET $${params.length}
    `, params);
    res.json({
      offers: result.rows,
      total: Number(countResult.rows[0].count),
      page: Number(page),
      pages: Math.ceil(Number(countResult.rows[0].count) / limit),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Buyer's bid history
router.get('/bids', auth, async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const offset = (page - 1) * limit;
  try {
    const countResult = await db.query(
      'SELECT COUNT(*) FROM bids WHERE bidder_id=$1', [req.user.id]
    );
    const result = await db.query(`
      SELECT b.*, a.current_price, a.ends_at, a.status as auction_status,
        a.winner_id, l.title as listing_title, l.photos as listing_photos,
        l.category, l.location,
        CASE WHEN a.winner_id=b.bidder_id THEN true ELSE false END as is_winning
      FROM bids b
      LEFT JOIN auctions a ON b.auction_id=a.id
      LEFT JOIN listings l ON a.listing_id=l.id
      WHERE b.bidder_id=$1
      ORDER BY b.created_at DESC
      LIMIT $2 OFFSET $3
    `, [req.user.id, limit, offset]);
    res.json({
      bids: result.rows,
      total: Number(countResult.rows[0].count),
      page: Number(page),
      pages: Math.ceil(Number(countResult.rows[0].count) / limit),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Buyer's favourites with price drop info
router.get('/favourites', auth, async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const offset = (page - 1) * limit;
  try {
    const countResult = await db.query(
      'SELECT COUNT(*) FROM favourites WHERE user_id=$1', [req.user.id]
    );
    const result = await db.query(`
      SELECT l.*, u.username as seller, f.price_at_save, f.created_at as saved_at,
        CASE WHEN l.price < f.price_at_save THEN true ELSE false END as price_dropped,
        CASE WHEN l.price < f.price_at_save
          THEN ROUND(((f.price_at_save - l.price)::numeric / f.price_at_save) * 100, 1)
          ELSE 0 END as drop_percentage
      FROM favourites f
      LEFT JOIN listings l ON f.listing_id=l.id
      LEFT JOIN users u ON l.user_id=u.id
      WHERE f.user_id=$1
      ORDER BY price_dropped DESC, f.created_at DESC
      LIMIT $2 OFFSET $3
    `, [req.user.id, limit, offset]);
    res.json({
      favourites: result.rows,
      total: Number(countResult.rows[0].count),
      page: Number(page),
      pages: Math.ceil(Number(countResult.rows[0].count) / limit),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Completed offline purchases from accepted offers and won auctions.
router.get('/purchases', auth, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT o.id, o.listing_id, o.amount, o.created_at, o.updated_at,
        COALESCE(bundle.title,l.title) AS listing_title,
        COALESCE(bundle.bundle_price,l.price) AS listing_price,
        l.photos AS listing_photos, l.category, l.location,
        u.username AS seller_name,
        EXISTS (SELECT 1 FROM reviews r WHERE r.reviewer_id=$1 AND r.listing_id=o.listing_id) AS reviewed,
        o.bundle_id,
        CASE WHEN o.bundle_id IS NOT NULL THEN 'bundle'
          WHEN EXISTS (SELECT 1 FROM auctions a WHERE a.listing_id=o.listing_id AND a.winner_id=o.buyer_id AND a.status='ended') THEN 'auction'
          ELSE 'offer' END AS purchase_type
      FROM offers o
      JOIN listings l ON o.listing_id=l.id
      JOIN users u ON l.user_id=u.id
      LEFT JOIN bundles bundle ON bundle.id=o.bundle_id
      WHERE o.buyer_id=$1 AND o.status='accepted' AND (
        (o.bundle_id IS NULL AND l.status='sold') OR
        (o.bundle_id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM bundle_items bi JOIN listings item ON item.id=bi.listing_id
          WHERE bi.bundle_id=o.bundle_id AND item.status <> 'sold'
        ))
      )

      UNION ALL

      SELECT b.id, l.id AS listing_id, b.amount, b.created_at,
        b.created_at AS updated_at, l.title AS listing_title,
        l.price AS listing_price, l.photos AS listing_photos, l.category,
        l.location, u.username AS seller_name,
        EXISTS (SELECT 1 FROM reviews r WHERE r.reviewer_id=$1 AND r.listing_id=l.id) AS reviewed,
        NULL::INTEGER AS bundle_id,
        'auction' AS purchase_type
      FROM auctions a
      JOIN listings l ON l.id=a.listing_id
      JOIN users u ON u.id=l.user_id
      JOIN bids b ON b.auction_id=a.id AND b.bidder_id=a.winner_id
        AND b.amount=(SELECT MAX(top.amount) FROM bids top WHERE top.auction_id=a.id)
      WHERE a.winner_id=$1 AND a.status='ended' AND l.status='sold'
        AND NOT EXISTS (
          SELECT 1 FROM offers o WHERE o.listing_id=l.id AND o.buyer_id=$1
            AND o.bundle_id IS NULL AND o.status='accepted'
        )

      ORDER BY updated_at DESC
    `, [req.user.id]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reviews given by the buyer
router.get('/reviews', auth, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT r.*, u.username as seller_name, l.title as listing_title
      FROM reviews r
      LEFT JOIN users u ON r.seller_id=u.id
      LEFT JOIN listings l ON r.listing_id=l.id
      WHERE r.reviewer_id=$1
      ORDER BY r.created_at DESC
    `, [req.user.id]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
