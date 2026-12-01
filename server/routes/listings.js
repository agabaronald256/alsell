const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Get all listings
router.get('/', async (req, res) => {
  const { category, condition, sort, q, lat, lng, radius, page = '1', limit = '24' } = req.query;
  const pageNumber = Number(page);
  const pageSize = Number(limit);
  const minPrice = req.query.price_min === undefined ? null : Number(req.query.price_min);
  const maxPrice = req.query.price_max === undefined ? null : Number(req.query.price_max);
  const hasCoordinates = lat !== undefined || lng !== undefined || radius !== undefined;
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50)
    return res.status(400).json({ error: 'Page must be positive and limit must be between 1 and 50' });
  if ((minPrice !== null && (!Number.isFinite(minPrice) || minPrice < 0)) ||
      (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice < 0)) ||
      (minPrice !== null && maxPrice !== null && minPrice > maxPrice))
    return res.status(400).json({ error: 'Price range is invalid' });
  if (req.query.location !== undefined && (typeof req.query.location !== 'string' || req.query.location.length > 100))
    return res.status(400).json({ error: 'Location filter must be 100 characters or fewer' });
  if (q !== undefined && (typeof q !== 'string' || q.length > 120))
    return res.status(400).json({ error: 'Search must be 120 characters or fewer' });
  if ((category !== undefined && typeof category !== 'string') ||
      (condition !== undefined && typeof condition !== 'string') ||
      (sort !== undefined && typeof sort !== 'string'))
    return res.status(400).json({ error: 'Listing filters must be single values' });
  if (hasCoordinates) {
    const latitude = Number(lat);
    const longitude = Number(lng);
    const searchRadius = Number(radius);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
        !Number.isFinite(searchRadius) || searchRadius <= 0 || searchRadius > 2000)
      return res.status(400).json({ error: 'Nearby search coordinates or radius are invalid' });
  }
  const offset = (pageNumber - 1) * pageSize;
  try {
    let where = ['l.status=$1'];
    let params = ['active'];
    if (category && category !== 'all') {
      params.push(category);
      where.push(`l.category=$${params.length}`);
    }
    if (condition && condition !== 'All') {
      params.push(condition);
      where.push(`l.condition=$${params.length}`);
    }
    if (q) {
      params.push(`%${q.trim()}%`);
      where.push(`(l.title ILIKE $${params.length} OR l.description ILIKE $${params.length})`);
    }
    if (req.query.location?.trim()) {
      params.push(`%${req.query.location.trim()}%`);
      where.push(`l.location ILIKE $${params.length}`);
    }
    if (minPrice !== null) {
      params.push(minPrice);
      where.push(`l.price >= $${params.length}`);
    }
    if (maxPrice !== null) {
      params.push(maxPrice);
      where.push(`l.price <= $${params.length}`);
    }
    if (hasCoordinates) {
      params.push(parseFloat(lat));
      params.push(parseFloat(lng));
      params.push(parseFloat(radius));
      where.push(`(
        6371 * acos(
          cos(radians($${params.length - 2})) * cos(radians(l.latitude)) *
          cos(radians(l.longitude) - radians($${params.length - 1})) +
          sin(radians($${params.length - 2})) * sin(radians(l.latitude))
        )
      ) < $${params.length}`);
    }

    const countResult = await db.query(
      `SELECT COUNT(*) FROM listings l WHERE ${where.join(' AND ')}`, params
    );
    const showcaseCountResult = await db.query(
      `SELECT COUNT(*) FROM listings WHERE status='active' AND is_showcase=true`
    );

    const whereClause = where.join(' AND ');
    let query = `
      SELECT l.*, u.username as seller, u.avatar_url, u.is_verified,
             u.is_showcase as seller_is_showcase,
             u.rating_avg as seller_rating, u.rating_count,
             u.trust_score as seller_trust_score,
             a.id as auction_id, a.current_price as auction_current_price,
             a.starting_price as auction_starting_price, a.ends_at as auction_ends_at,
             a.status as auction_status,
             (SELECT COUNT(*) FROM bids b WHERE b.auction_id=a.id) as bid_count
      FROM listings l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN auctions a ON l.id = a.listing_id
      WHERE ${whereClause}
    `;
    if (sort === 'price-low') query += ' ORDER BY l.is_boosted DESC NULLS LAST, l.price ASC';
    else if (sort === 'price-high') query += ' ORDER BY l.is_boosted DESC NULLS LAST, l.price DESC';
    else query += ' ORDER BY l.is_boosted DESC NULLS LAST, l.created_at DESC';

    params.push(pageSize, offset);
    const result = await db.query(`${query} LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
    res.json({
      listings: result.rows,
      total: Number(countResult.rows[0].count),
      page: pageNumber,
      pages: Math.ceil(Number(countResult.rows[0].count) / pageSize),
      showcase_count: Number(showcaseCountResult.rows[0].count),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single listing
router.get('/:id', async (req, res) => {
  try {
    const result = await db.query(
  `SELECT l.*, u.username as seller, u.avatar_url, u.is_verified,
          u.is_showcase as seller_is_showcase,
          u.rating_avg as seller_rating, u.rating_count,
          u.trust_score as seller_trust_score,
          a.id as auction_id, a.current_price as auction_current_price,
          a.starting_price as auction_starting_price, a.ends_at as auction_ends_at,
          a.status as auction_status,
          (SELECT COUNT(*) FROM bids b WHERE b.auction_id=a.id) as bid_count
   FROM listings l
   LEFT JOIN users u ON l.user_id = u.id
   LEFT JOIN auctions a ON l.id = a.listing_id
   WHERE l.id=$1 AND l.status='active'`,
  [req.params.id]
);
    if (!result.rows.length) return res.status(404).json({ error: 'Listing not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create listing (protected)
router.post('/', auth, async (req, res) => {
  const { title, description, price, category, condition, location, latitude, longitude, photos, request_id } = req.body || {};
  const status = req.body?.status ?? 'active';
  const numericPrice = Number(price);
  const validConditions = ['Brand new', 'Like new', 'Used', 'For parts'];
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 120 ||
      !Number.isFinite(numericPrice) || numericPrice <= 0 ||
      typeof category !== 'string' || !category.trim())
    return res.status(400).json({ error: 'A title, category and positive price are required' });
  if (description !== undefined && (typeof description !== 'string' || description.length > 5000))
    return res.status(400).json({ error: 'Description must be 5000 characters or fewer' });
  if (!validConditions.includes(condition))
    return res.status(400).json({ error: 'Choose a valid item condition' });
  if (!['active', 'pending', 'draft'].includes(status))
    return res.status(400).json({ error: 'Choose Publish now, Submit for review or Save as draft' });
  if (typeof location !== 'string' || !location.trim() || location.trim().length > 120)
    return res.status(400).json({ error: 'A location up to 120 characters is required' });
  if (photos !== undefined && (!Array.isArray(photos) || photos.length > 10 || photos.some(url => typeof url !== 'string')))
    return res.status(400).json({ error: 'A listing can have up to 10 photo URLs' });
  if (request_id !== undefined && (typeof request_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request_id)))
    return res.status(400).json({ error: 'Listing request identifier is invalid' });
  const hasCoordinates = latitude !== undefined && latitude !== null || longitude !== undefined && longitude !== null;
  if (hasCoordinates && (!Number.isFinite(Number(latitude)) || Number(latitude) < -90 || Number(latitude) > 90 ||
      !Number.isFinite(Number(longitude)) || Number(longitude) < -180 || Number(longitude) > 180))
    return res.status(400).json({ error: 'Location coordinates are invalid' });
  try {
    const values = [req.user.id, title.trim(), description?.trim() || '', numericPrice, category.trim(), condition, location.trim(), latitude ?? null, longitude ?? null, photos || [], status];
    const result = request_id
      ? await db.query(
          `INSERT INTO listings (user_id, title, description, price, category, condition, location, latitude, longitude, photos, status, request_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT (user_id, request_id) WHERE request_id IS NOT NULL
           DO UPDATE SET request_id=EXCLUDED.request_id
           RETURNING *`,
          [...values, request_id]
        )
      : await db.query(
          `INSERT INTO listings (user_id, title, description, price, category, condition, location, latitude, longitude, photos, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
          values
        );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update listing (protected, owner only)
router.patch('/:id', auth, async (req, res) => {
  const body = req.body || {};
  const allowedStatuses = ['active', 'paused', 'sold', 'pending', 'draft'];
  if (body.status !== undefined && ![...allowedStatuses, 'reserved', 'removed'].includes(body.status))
    return res.status(400).json({ error: 'Choose a valid listing status' });
  if (body.price !== undefined && (!Number.isFinite(Number(body.price)) || Number(body.price) <= 0))
    return res.status(400).json({ error: 'Price must be greater than zero' });
  if (body.title !== undefined && (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 120))
    return res.status(400).json({ error: 'Title must be between 1 and 120 characters' });
  if (body.description !== undefined && (typeof body.description !== 'string' || body.description.length > 5000))
    return res.status(400).json({ error: 'Description must be 5000 characters or fewer' });
  if (body.category !== undefined && (typeof body.category !== 'string' || !body.category.trim() || body.category.length > 80))
    return res.status(400).json({ error: 'Choose a valid category' });
  if (body.condition !== undefined && !['Brand new', 'Like new', 'Used', 'For parts'].includes(body.condition))
    return res.status(400).json({ error: 'Choose a valid item condition' });
  if (body.location !== undefined && (typeof body.location !== 'string' || !body.location.trim() || body.location.trim().length > 120))
    return res.status(400).json({ error: 'Location must be between 1 and 120 characters' });
  if (body.photos !== undefined && (!Array.isArray(body.photos) || body.photos.length > 10 || body.photos.some(url => typeof url !== 'string')))
    return res.status(400).json({ error: 'A listing can have up to 10 photo URLs' });
  for (const coordinate of ['latitude', 'longitude']) {
    if (body[coordinate] !== undefined && body[coordinate] !== null && !Number.isFinite(Number(body[coordinate])))
      return res.status(400).json({ error: 'Location coordinates are invalid' });
  }
  if (body.latitude !== undefined && body.latitude !== null && (Number(body.latitude) < -90 || Number(body.latitude) > 90))
    return res.status(400).json({ error: 'Latitude must be between -90 and 90' });
  if (body.longitude !== undefined && body.longitude !== null && (Number(body.longitude) < -180 || Number(body.longitude) > 180))
    return res.status(400).json({ error: 'Longitude must be between -180 and 180' });
  if ((body.latitude !== undefined) !== (body.longitude !== undefined) ||
      (body.latitude === null) !== (body.longitude === null))
    return res.status(400).json({ error: 'Set both location coordinates or neither' });

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const check = await client.query('SELECT * FROM listings WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!check.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Listing not found' }); }
    const current = check.rows[0];
    if (String(current.user_id) !== String(req.user.id)) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'You can only edit your own listings' }); }
    if (current.status === 'pending' && body.status === 'active') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'A pending listing must be approved by AlSell before publishing' });
    }
    if (current.status === 'removed') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This listing was removed and cannot be edited' }); }
    if (body.status === 'removed' && current.status !== 'removed') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Use the delete action to remove a listing' });
    }
    if (body.status === 'reserved' && current.status !== 'reserved') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Reserved status is set by an accepted offer' });
    }
    if (current.is_auction && body.price !== undefined) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Auction price is managed by the auction' });
    }
    if (current.is_auction && body.status !== undefined && !['active', 'pending', 'draft'].includes(body.status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Auctions can only be published, submitted for review or saved as drafts' });
    }
    if (current.is_auction && ['pending', 'draft'].includes(body.status) && current.status === 'active') {
      const bids = await client.query('SELECT COUNT(*) FROM bids b JOIN auctions a ON a.id=b.auction_id WHERE a.listing_id=$1', [req.params.id]);
      if (Number(bids.rows[0].count) > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'An auction with bids cannot be moved to review or draft' });
      }
    }
    if (body.status && body.status !== current.status && current.status === 'sold') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Sold listings cannot be reopened. Create a new listing instead.' });
    }

    const result = await client.query(
      `UPDATE listings SET
        title = COALESCE($1, title),
        description = COALESCE($2, description),
        price = COALESCE($3, price),
        condition = COALESCE($4, condition),
        status = COALESCE($5, status),
        location = COALESCE($6, location),
        category = COALESCE($7, category),
        photos = COALESCE($8, photos),
        latitude = COALESCE($9, latitude),
        longitude = COALESCE($10, longitude)
       WHERE id=$11 RETURNING *`,
      [body.title?.trim() ?? null, body.description ?? null, body.price ?? null,
       body.condition ?? null, body.status ?? null, body.location ?? null,
       body.category ?? null, body.photos ?? null, body.latitude ?? null,
       body.longitude ?? null, req.params.id]
    );
    if (current.is_auction && body.status !== undefined) {
      await client.query('UPDATE auctions SET status=$1 WHERE listing_id=$2', [body.status, req.params.id]);
    }
    if (body.status === 'sold' && current.status !== 'sold') {
      const affected = await client.query(
        `UPDATE offers SET status='declined', updated_at=NOW()
         WHERE status IN ('pending','countered')
           AND (listing_id=$1 OR bundle_id IN (
             SELECT bundle_id FROM bundle_items WHERE listing_id=$1
           )) RETURNING buyer_id`,
        [req.params.id]
      );
      for (const offer of affected.rows) {
        await client.query(
          `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_declined', $2)`,
          [offer.buyer_id, `The listing "${current.title}" was marked sold.`]
        );
      }
      const accepted = await client.query(
        `SELECT DISTINCT o.id, o.buyer_id, o.bundle_id, COALESCE(bundle.title, l.title) AS deal_title
         FROM offers o
         JOIN listings l ON l.id=o.listing_id
         LEFT JOIN bundles bundle ON bundle.id=o.bundle_id
         WHERE o.status='accepted' AND (
           o.listing_id=$1 OR o.bundle_id IN (
             SELECT bi.bundle_id FROM bundle_items bi WHERE bi.listing_id=$1
           )
         )`,
        [req.params.id]
      );
      for (const offer of accepted.rows) {
        if (offer.bundle_id) {
          const remaining = await client.query(
            `SELECT COUNT(*) FROM bundle_items bi
             JOIN listings item ON item.id=bi.listing_id
             WHERE bi.bundle_id=$1 AND item.status <> 'sold'`,
            [offer.bundle_id]
          );
          if (Number(remaining.rows[0].count) > 0) continue;
        }
        await client.query(
          `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'sale_completed', $2)`,
          [offer.buyer_id, `The seller confirmed the handover for "${offer.deal_title}". You can now leave a review in Purchase History.`]
        );
      }
    } else if (['active', 'paused'].includes(body.status) && current.status === 'reserved') {
      const accepted = await client.query(
        `SELECT o.id, o.buyer_id, o.bundle_id
         FROM offers o WHERE o.status='accepted' AND (
           o.listing_id=$1 OR o.bundle_id IN (
             SELECT bi.bundle_id FROM bundle_items bi WHERE bi.listing_id=$1
           )
         )`,
        [req.params.id]
      );
      for (const offer of accepted.rows) {
        if (offer.bundle_id) {
          const bundleItems = await client.query(
            'SELECT listing_id FROM bundle_items WHERE bundle_id=$1', [offer.bundle_id]
          );
          const listingIds = bundleItems.rows.map(item => item.listing_id);
          await client.query(
            `UPDATE listings SET status='active' WHERE id=ANY($1) AND id<>$2 AND status='reserved'`,
            [listingIds, req.params.id]
          );
        }
        await client.query(
          `UPDATE offers SET status='declined', updated_at=NOW() WHERE id=$1`, [offer.id]
        );
        await client.query(
          `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_declined', $2)`,
          [offer.buyer_id, `The seller reopened "${current.title}" and withdrew the accepted deal.`]
        );
      }
      // If this reservation came from an ended auction, clear its winner as well so
      // the released bidder cannot later review a different buyer's completed sale.
      await client.query(
        `UPDATE auctions SET winner_id=NULL
         WHERE listing_id=$1 AND status='ended' AND winner_id IS NOT NULL`,
        [req.params.id]
      );
    }
    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to update listing' });
  } finally {
    client.release();
  }
});

// Delete listing (protected, owner only)
router.delete('/:id', auth, async (req, res) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // Match auction completion's lock order (auction, then listing) so deleting an
    // auction cannot deadlock with the scheduled end-of-auction worker.
    const auctionRef = await client.query('SELECT id FROM auctions WHERE listing_id=$1', [req.params.id]);
    let auction = null;
    if (auctionRef.rows.length) {
      const lockedAuction = await client.query('SELECT * FROM auctions WHERE id=$1 FOR UPDATE', [auctionRef.rows[0].id]);
      auction = lockedAuction.rows[0] || null;
    }
    const check = await client.query('SELECT * FROM listings WHERE id=$1 FOR UPDATE', [req.params.id]);
    if (!check.rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Not found' }); }
    const listing = check.rows[0];
    if (String(listing.user_id) !== String(req.user.id)) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Forbidden' }); }
    if (listing.status === 'reserved' || listing.status === 'sold') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'A reserved or sold listing cannot be removed' });
    }
    if (auction?.status === 'active') {
      await client.query("UPDATE auctions SET status='cancelled', winner_id=NULL WHERE id=$1", [auction.id]);
      const bidders = await client.query(
        'SELECT DISTINCT bidder_id FROM bids WHERE auction_id=$1', [auction.id]
      );
      for (const bidder of bidders.rows) {
        await client.query(
          `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'auction_ended', $2)`,
          [bidder.bidder_id, `The seller removed the auction for "${listing.title}". Your bids are no longer active.`]
        );
      }
    }
    await client.query(`UPDATE listings SET status='removed' WHERE id=$1`, [req.params.id]);
    const affected = await client.query(
      `UPDATE offers SET status='declined', updated_at=NOW()
       WHERE status IN ('pending','countered')
         AND (listing_id=$1 OR bundle_id IN (
           SELECT bundle_id FROM bundle_items WHERE listing_id=$1
         )) RETURNING buyer_id`, [req.params.id]
    );
    for (const offer of affected.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, type, message) VALUES ($1, 'offer_declined', $2)`,
        [offer.buyer_id, `The listing "${listing.title}" was removed by the seller.`]
      );
    }
    await client.query('COMMIT');
    res.json({ message: 'Listing removed' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ error: 'Unable to remove listing' });
  } finally {
    client.release();
  }
});

module.exports = router;
