const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Get messages for an offer
router.get('/:offer_id', auth, async (req, res) => {
  try {
    const offer = await db.query(
      `SELECT o.*, COALESCE(l.user_id, b.seller_id) as seller_id
       FROM offers o LEFT JOIN listings l ON o.listing_id = l.id
       LEFT JOIN bundles b ON b.id = o.bundle_id
       WHERE o.id=$1`,
      [req.params.offer_id]
    );
    if (!offer.rows.length) return res.status(404).json({ error: 'Offer not found' });
    const o = offer.rows[0];
    if (String(o.buyer_id) !== String(req.user.id) && String(o.seller_id) !== String(req.user.id))
      return res.status(403).json({ error: 'Not authorized' });

    const result = await db.query(
      `SELECT m.*, u.username as sender_name
       FROM messages m LEFT JOIN users u ON m.sender_id = u.id
       WHERE m.offer_id=$1 ORDER BY m.sent_at ASC`,
      [req.params.offer_id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send a message
router.post('/', auth, async (req, res) => {
  const { offer_id, body } = req.body;
  if (!Number.isInteger(Number(offer_id)) || Number(offer_id) < 1 || typeof body !== 'string')
    return res.status(400).json({ error: 'A valid offer_id and message body are required' });
  const messageBody = body.trim();
  if (!messageBody) return res.status(400).json({ error: 'Message cannot be empty' });
  if (messageBody.length > 2000) return res.status(400).json({ error: 'Message must be 2000 characters or fewer' });
  try {
    const offer = await db.query(
      `SELECT o.buyer_id, COALESCE(l.user_id, b.seller_id) AS seller_id
       FROM offers o LEFT JOIN listings l ON l.id=o.listing_id
       LEFT JOIN bundles b ON b.id=o.bundle_id
       WHERE o.id=$1`,
      [Number(offer_id)]
    );
    if (!offer.rows.length) return res.status(404).json({ error: 'Offer not found' });
    const { buyer_id, seller_id } = offer.rows[0];
    if (String(req.user.id) !== String(buyer_id) && String(req.user.id) !== String(seller_id))
      return res.status(403).json({ error: 'Not authorized' });

    const result = await db.query(
      `INSERT INTO messages (offer_id, sender_id, body)
       VALUES ($1, $2, $3) RETURNING *`,
      [Number(offer_id), req.user.id, messageBody]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
