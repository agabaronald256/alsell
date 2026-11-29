const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// A review is available only after the seller marks a completed deal as sold.
router.get('/eligibility/:listing_id', auth, async (req, res) => {
  const listingId = Number(req.params.listing_id);
  if (!Number.isInteger(listingId) || listingId < 1)
    return res.status(400).json({ error: 'Invalid listing id' });
  try {
    const result = await db.query(
      `SELECT l.user_id AS seller_id,
        (EXISTS (
          SELECT 1 FROM offers o
          WHERE o.listing_id=l.id AND o.buyer_id=$2 AND o.status='accepted'
            AND (o.bundle_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM bundle_items bi JOIN listings item ON item.id=bi.listing_id
              WHERE bi.bundle_id=o.bundle_id AND item.status <> 'sold'
            ))
        ) OR EXISTS (
          SELECT 1 FROM auctions a
          WHERE a.listing_id=l.id AND a.winner_id=$2 AND a.status='ended'
        )) AS has_completed_deal,
        l.status='sold' AS seller_confirmed_sold,
        EXISTS (
          SELECT 1 FROM reviews r
          WHERE r.listing_id=l.id AND r.reviewer_id=$2
        ) AS already_reviewed
       FROM listings l WHERE l.id=$1`,
      [listingId, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Listing not found' });
    const listing = result.rows[0];
    res.json({
      eligible: String(listing.seller_id) !== String(req.user.id) && listing.has_completed_deal &&
        listing.seller_confirmed_sold && !listing.already_reviewed,
      already_reviewed: listing.already_reviewed,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get reviews for a seller
router.get('/seller/:seller_id', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT r.*, u.username as reviewer_name
       FROM reviews r
       LEFT JOIN users u ON r.reviewer_id = u.id
       WHERE r.seller_id=$1
       ORDER BY r.created_at DESC`,
      [req.params.seller_id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Leave a review
router.post('/', auth, async (req, res) => {
  const { listing_id, rating, comment } = req.body;
  const listingId = Number(listing_id);
  const numericRating = Number(rating);
  if (!Number.isInteger(listingId) || listingId < 1 || !Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5)
    return res.status(400).json({ error: 'A listing and a rating from 1 to 5 are required' });
  if (comment !== undefined && (typeof comment !== 'string' || comment.length > 1000))
    return res.status(400).json({ error: 'Review comments must be 1000 characters or fewer' });
  try {
    const eligibility = await db.query(
      `SELECT l.user_id AS seller_id,
        (EXISTS (
          SELECT 1 FROM offers o
          WHERE o.listing_id=l.id AND o.buyer_id=$2 AND o.status='accepted'
            AND (o.bundle_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM bundle_items bi JOIN listings item ON item.id=bi.listing_id
              WHERE bi.bundle_id=o.bundle_id AND item.status <> 'sold'
            ))
        ) OR EXISTS (
          SELECT 1 FROM auctions a
          WHERE a.listing_id=l.id AND a.winner_id=$2 AND a.status='ended'
        )) AS has_completed_deal,
        l.status='sold' AS seller_confirmed_sold
       FROM listings l WHERE l.id=$1`,
      [listingId, req.user.id]
    );
    if (!eligibility.rows.length) return res.status(404).json({ error: 'Listing not found' });
    const sellerId = eligibility.rows[0].seller_id;
    if (String(sellerId) === String(req.user.id))
      return res.status(400).json({ error: 'Cannot review yourself' });
    if (!eligibility.rows[0].has_completed_deal || !eligibility.rows[0].seller_confirmed_sold)
      return res.status(403).json({ error: 'You can review after the seller confirms the completed deal by marking the item sold' });

    const result = await db.query(
      `INSERT INTO reviews (reviewer_id, seller_id, listing_id, rating, comment)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user.id, sellerId, listingId, numericRating, comment?.trim() || null]
    );

    // Update seller average rating
    await db.query(
      `UPDATE users SET
        rating_avg = (SELECT AVG(rating) FROM reviews WHERE seller_id=$1),
        rating_count = (SELECT COUNT(*) FROM reviews WHERE seller_id=$1)
       WHERE id=$1`,
      [sellerId]
    );

    // Notify seller
    await db.query(
      `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'new_review', $2)`,
      [sellerId, `You received a ${numericRating}-star review!`]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505')
      return res.status(400).json({ error: 'You have already reviewed this listing' });
    res.status(500).json({ error: err.message });
  }
});

// Get seller profile with stats
router.get('/profile/:user_id', async (req, res) => {
  try {
    const user = await db.query(
      `SELECT id, username, avatar_url, bio, is_verified, rating_avg, rating_count, created_at
       FROM users WHERE id=$1`,
      [req.params.user_id]
    );
    if (!user.rows.length) return res.status(404).json({ error: 'User not found' });

    const listings = await db.query(
      `SELECT id, title, price, condition, location, category, created_at
       FROM listings WHERE user_id=$1 AND status='active'
       ORDER BY created_at DESC`,
      [req.params.user_id]
    );

    const reviews = await db.query(
      `SELECT r.*, u.username as reviewer_name
       FROM reviews r LEFT JOIN users u ON r.reviewer_id = u.id
       WHERE r.seller_id=$1 ORDER BY r.created_at DESC LIMIT 10`,
      [req.params.user_id]
    );

    res.json({
      user: user.rows[0],
      listings: listings.rows,
      reviews: reviews.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
