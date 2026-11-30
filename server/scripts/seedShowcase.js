require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const db = require('../db');

const SHOWCASE_USERS = [
  { key: 'tech', email: 'tech@alsellmarketplace.com', username: 'Kampala Tech & Solar' },
  { key: 'home', email: 'home@alsellmarketplace.com', username: 'Kireka Home & Living' },
  { key: 'fresh', email: 'fresh@alsellmarketplace.com', username: 'Fresh Route Uganda' },
  { key: 'amina', email: 'amina@alsellmarketplace.com', username: 'Amina N.' },
  { key: 'david', email: 'david@alsellmarketplace.com', username: 'David K.' },
];

const PRODUCTS = [
  { key: 'galaxy', seller: 'tech', title: 'Samsung Galaxy A34 5G · 128GB', description: 'Clean, tested phone with original box and USB-C cable. Battery health is strong; meet in Ntinda so you can inspect it before paying.', price: 680000, category: 'electronics', condition: 'Like new', location: 'Ntinda, Kampala', latitude: 0.3622, longitude: 32.6182 },
  { key: 'solar', seller: 'tech', title: '200W solar starter kit for a small home', description: 'Panel, charge controller, four LED bulbs and installation advice included. Battery is optional. Seller can explain expected runtime before you decide.', price: 1200000, category: 'electronics', condition: 'Used', location: 'Kireka, Wakiso', latitude: 0.3478, longitude: 32.6502 },
  { key: 'laptop', seller: 'tech', title: 'HP EliteBook 840 G8 · 16GB RAM', description: 'Core i5, 512GB SSD, webcam and keyboard tested. Includes charger and a 7-day personal check period.', price: 1450000, category: 'electronics', condition: 'Like new', location: 'Nakasero, Kampala', latitude: 0.3156, longitude: 32.5811 },
  { key: 'vitz', seller: 'tech', title: 'Toyota Vitz 2016 · automatic · UAX', description: 'Compact city car with working AC, reverse camera and current inspection documents. Viewings by appointment in Kampala; inspect before committing.', price: 23500000, category: 'cars', condition: 'Used', location: 'Kawempe, Kampala', latitude: 0.3940, longitude: 32.5550 },
  { key: 'rental', seller: 'home', title: 'Self-contained room near Kira Road', description: 'One-bedroom rental with secure parking, water tank and prepaid power. UGX 650,000 per month; viewing arranged directly with the landlord.', price: 650000, category: 'property', condition: 'N/A', location: 'Kira, Wakiso', latitude: 0.4146, longitude: 32.6412 },
  { key: 'dining', seller: 'home', title: 'Handmade dining table with 6 chairs', description: 'Locally made hardwood set, recently refinished. Table is 1.5m long; buyer can inspect the finish in Kireka.', price: 780000, category: 'home', condition: 'Like new', location: 'Kireka, Wakiso', latitude: 0.3478, longitude: 32.6502 },
  { key: 'sofa', seller: 'home', title: 'Three-seat sofa set · removable covers', description: 'Comfortable three-seat set with washable covers and sturdy frame. Seller can help arrange a local pickup quote.', price: 850000, category: 'home', condition: 'Used', location: 'Jinja City', latitude: 0.4479, longitude: 33.2026 },
  { key: 'kitenge', seller: 'home', title: 'Kitenge weekend dress · size M', description: 'Made by a local tailor, cotton lining, worn twice. Chest 92cm and length 105cm.', price: 75000, category: 'fashion', condition: 'Like new', location: 'Entebbe, Wakiso', latitude: 0.0616, longitude: 32.4469 },
  { key: 'boots', seller: 'home', title: 'Football boots · size 42', description: 'Firm-ground boots with studs in good condition. Pickup near Kireka; check fit before completing the deal.', price: 110000, category: 'sports', condition: 'Used', location: 'Kireka, Wakiso', latitude: 0.3478, longitude: 32.6502 },
  { key: 'matooke', seller: 'fresh', title: 'Fresh matooke · 4 bunches from Wakiso', description: 'Harvested this morning from a family garden. Four medium bunches; agree on pickup time in Wakiso by chat.', price: 120000, category: 'other', condition: 'Brand new', location: 'Wakiso Town', latitude: 0.4044, longitude: 32.4594 },
  { key: 'eggs', seller: 'fresh', title: 'Local farm eggs · 3 trays', description: 'Three trays of fresh eggs collected from a small farm near Mpigi. Collection today; ask about the next batch in chat.', price: 54000, category: 'other', condition: 'Brand new', location: 'Mpigi', latitude: 0.2250, longitude: 32.3130 },
  { key: 'passion', seller: 'fresh', title: 'Passion fruit · 10kg harvest box', description: 'Fresh mixed-size passion fruit from a small Mbarara grower. Suitable for juice stalls or a large household.', price: 80000, category: 'other', condition: 'Brand new', location: 'Mbarara City', latitude: -0.6072, longitude: 30.6545 },
  { key: 'books', seller: 'fresh', title: 'Secondary school revision books · S1 to S4', description: 'Mixed science and mathematics revision books. Titles and editions vary; message for the full list before pickup.', price: 65000, category: 'books', condition: 'Used', location: 'Gulu City', latitude: 2.7746, longitude: 32.2990 },
  { key: 'guitar', seller: 'tech', title: 'Acoustic guitar with soft case', description: 'Full-size steel-string guitar, tuned and ready to play. Includes a soft carry case and two spare picks.', price: 350000, category: 'hobbies', condition: 'Used', location: 'Entebbe, Wakiso', latitude: 0.0616, longitude: 32.4469 },
  { key: 'repair', seller: 'fresh', title: 'Fridge repair call-out · Kampala and Wakiso', description: 'Local technician offers diagnosis and repair for common domestic fridges. UGX 35,000 call-out fee; parts and final work are agreed after diagnosis.', price: 35000, category: 'other', condition: 'N/A', location: 'Kampala / Wakiso', latitude: 0.3476, longitude: 32.5825 },
  { key: 'reserved', seller: 'home', title: '32-inch television · offer accepted', description: 'A buyer has accepted the seller’s offer. The listing is reserved while payment and collection are arranged directly.', price: 420000, category: 'electronics', condition: 'Used', location: 'Kampala Central', latitude: 0.3476, longitude: 32.5825, status: 'reserved' },
  { key: 'sold', seller: 'fresh', title: 'Rice sack · sold', description: 'A completed sale from Fresh Route Uganda. The buyer shared feedback after collection.', price: 95000, category: 'other', condition: 'Brand new', location: 'Nakasero, Kampala', latitude: 0.3156, longitude: 32.5811, status: 'sold' },
  { key: 'study-desk', seller: 'home', title: 'Solid wood study desk · set item', description: 'Part of the completed Study Corner set, with a matching chair.', price: 350000, category: 'home', condition: 'Used', location: 'Kampala Central', latitude: 0.3476, longitude: 32.5825, status: 'sold' },
  { key: 'study-chair', seller: 'home', title: 'Ergonomic study chair · set item', description: 'Part of the completed Study Corner set, paired with a solid wood desk.', price: 180000, category: 'home', condition: 'Used', location: 'Kampala Central', latitude: 0.3476, longitude: 32.5825, status: 'sold' },
  { key: 'active-auction', seller: 'tech', title: 'JBL portable speaker · timed auction', description: 'Portable Bluetooth speaker in excellent condition. Current bid is UGX 180,000; reserve is UGX 195,000. Auction closes in 36 hours.', price: 210000, category: 'electronics', condition: 'Like new', location: 'Ntinda, Kampala', latitude: 0.3622, longitude: 32.6182, isAuction: true },
  { key: 'ended-auction', seller: 'tech', title: 'Mountain bike · auction completed', description: 'Auction closed with a winning bid of UGX 480,000. The buyer and seller can arrange inspection and handover in chat.', price: 480000, category: 'sports', condition: 'Used', location: 'Kampala Central', latitude: 0.3476, longitude: 32.5825, status: 'sold' },
  { key: 'tablet', seller: 'tech', title: 'Samsung Galaxy Tab A9+ · 128GB', description: 'Large-screen Android tablet with a folio cover and USB-C charger. Meet in Ntinda to check the screen, speakers and charging port.', price: 820000, category: 'electronics', condition: 'Like new', location: 'Ntinda, Kampala', latitude: 0.3622, longitude: 32.6182 },
  { key: 'blender', seller: 'home', title: '2-litre countertop blender · 700W', description: 'Four-speed blender with glass jar and pulse setting. Includes the lid and measuring cap; inspect the motor before purchase.', price: 165000, category: 'home', condition: 'Used', location: 'Nakasero, Kampala', latitude: 0.3156, longitude: 32.5811 },
  { key: 'sewing-machine', seller: 'amina', title: 'Electric sewing machine with foot pedal', description: 'Working home sewing machine with foot pedal, bobbins and basic presser feet. Seller can demonstrate stitching at pickup.', price: 490000, category: 'hobbies', condition: 'Used', location: 'Gulu City', latitude: 2.7746, longitude: 32.2990 },
  { key: 'rental-2bed', seller: 'home', title: 'Two-bedroom apartment near Ntinda Market', description: 'Two-bedroom apartment with a sitting room, fitted kitchen, water storage and parking. UGX 1,200,000 per month; arrange a viewing with the landlord.', price: 1200000, category: 'property', condition: 'N/A', location: 'Ntinda, Kampala', latitude: 0.3622, longitude: 32.6182 },
  { key: 'tomatoes', seller: 'fresh', title: 'Fresh tomatoes · 10kg market crate', description: 'Ripe tomatoes packed in a 10kg crate for home use or a small food business. Confirm the harvest and collection time with the seller.', price: 48000, category: 'other', condition: 'Brand new', location: 'Mpigi', latitude: 0.2250, longitude: 32.3130 },
  { key: 'rice-sack', seller: 'fresh', title: 'White rice · 10kg sack', description: 'Clean long-grain rice in a sealed 10kg sack. Ask the seller about the variety and collection point before arranging pickup.', price: 49000, category: 'other', condition: 'Brand new', location: 'Kampala Central', latitude: 0.3476, longitude: 32.5825 },
  { key: 'mountain-bike', seller: 'david', title: 'Mountain bike · 27.5-inch wheels', description: 'Hardtail mountain bike with front suspension and disc brakes. Inspect the frame, gears and brakes before agreeing on collection.', price: 780000, category: 'sports', condition: 'Used', location: 'Jinja City', latitude: 0.4479, longitude: 33.2026 },
  { key: 'baby-stroller', seller: 'amina', title: 'Foldable baby stroller · compact frame', description: 'Compact foldable stroller with sun canopy, storage basket and adjustable handle. Check the folding latch and wheels at pickup.', price: 380000, category: 'other', condition: 'Used', location: 'Kampala Central', latitude: 0.3476, longitude: 32.5825 },
  { key: 'dining-chairs', seller: 'home', title: 'Pair of handmade wooden dining chairs', description: 'Locally made hardwood dining chairs with a smooth, recently refinished surface. View and check both chairs in Kireka.', price: 260000, category: 'home', condition: 'Like new', location: 'Kireka, Wakiso', latitude: 0.3478, longitude: 32.6502 },
  { key: 'corolla', seller: 'david', title: 'Toyota Corolla Axio 2015 · automatic', description: 'Compact saloon with automatic transmission, air conditioning and reverse camera. Arrange a daytime viewing and inspect the service records before purchase.', price: 18900000, category: 'cars', condition: 'Used', location: 'Kira, Wakiso', latitude: 0.4146, longitude: 32.6412 },
  { key: 'tomatoes-household', seller: 'fresh', title: 'Fresh tomatoes · 5kg household crate', description: 'Fresh market tomatoes packed in a 5kg crate. Ask the seller to confirm the day’s harvest and pickup time.', price: 28000, category: 'other', condition: 'Brand new', location: 'Wakiso Town', latitude: 0.4044, longitude: 32.4594 },
  { key: 'eggs-wakiso', seller: 'fresh', title: 'Farm eggs · 1 tray', description: 'One tray of farm eggs collected near Wakiso. Confirm availability and collection timing in chat before travelling.', price: 18000, category: 'other', condition: 'Brand new', location: 'Wakiso Town', latitude: 0.4044, longitude: 32.4594 },
  { key: 'chairs-pair', seller: 'home', title: 'Solid wood dining chairs · pair', description: 'Pair of sturdy wooden dining chairs with a smooth finish. Inspect the joints and seat surfaces in Kireka.', price: 240000, category: 'home', condition: 'Used', location: 'Kireka, Wakiso', latitude: 0.3478, longitude: 32.6502 },
  { key: 'revision-books', seller: 'david', title: 'Primary revision books · P5 to P7', description: 'Mixed primary revision books for upper primary learners. Editions vary; message the seller for a title list before pickup.', price: 42000, category: 'books', condition: 'Used', location: 'Gulu City', latitude: 2.7746, longitude: 32.2990 },
];

const STOCK_PHOTOS = {
  galaxy: { id: 8381358, photographer: 'Damian Barczak', page: 'https://www.pexels.com/photo/a-close-up-shot-of-a-smartphone-8381358/' },
  solar: { id: 7102661, photographer: 'Dimitri C', page: 'https://www.pexels.com/photo/solar-panels-7102661/' },
  laptop: { id: 6135922, photographer: 'Luca Sammarco', page: 'https://www.pexels.com/photo/close-up-photo-of-a-laptop-6135922/' },
  vitz: { id: 14965006, photographer: 'Yiğit Melih Berber', page: 'https://www.pexels.com/photo/a-car-at-a-parking-lot-14965006/' },
  rental: { id: 7587865, photographer: 'Max Vakhtbovych', page: 'https://www.pexels.com/photo/a-spacious-living-room-with-couch-and-flat-screen-television-on-the-wall-7587865/' },
  dining: { id: 8763065, photographer: 'Pavel Danilyuk', page: 'https://www.pexels.com/photo/brown-wooden-dining-table-with-chairs-8763065/' },
  sofa: { id: 5490303, photographer: 'Rachel Claire', page: 'https://www.pexels.com/photo/interior-of-living-room-with-sofa-and-armchair-5490303/' },
  kitenge: { id: 5885840, photographer: 'Polina Tankilevitch', page: 'https://www.pexels.com/photo/woman-wearing-a-dress-5885840/' },
  boots: { id: 32962876, photographer: 'Muhammed Ali Önem', page: 'https://www.pexels.com/photo/close-up-of-football-boots-on-grass-field-32962876/' },
  matooke: { id: 36075337, photographer: 'Jonathan Córdova R.', page: 'https://www.pexels.com/photo/vibrant-display-of-fresh-bananas-at-market-36075337/' },
  eggs: { id: 10111492, photographer: 'Engin Akyurt', page: 'https://www.pexels.com/photo/eggs-in-an-egg-tray-10111492/' },
  passion: { id: 6332803, photographer: 'Bogdan Krupin', page: 'https://www.pexels.com/photo/a-sliced-passion-fruit-on-a-flat-surface-6332803/' },
  books: { id: 2228587, photographer: 'Thought Catalog', page: 'https://www.pexels.com/photo/stacked-books-2228587/' },
  guitar: { id: 17651166, photographer: 'Yakup Polat', page: 'https://www.pexels.com/photo/guitar-and-a-stack-of-books-17651166/' },
  repair: { id: 32588545, photographer: 'Bulat843', page: 'https://www.pexels.com/photo/technician-repairing-appliance-in-workshop-32588545/' },
  reserved: { id: 14715808, photographer: 'Curtis Adams', page: 'https://www.pexels.com/photo/a-flat-screen-television-on-a-wooden-rack-near-the-table-with-plant-14715808/' },
  sold: { id: 5472000, photographer: 'Ines Iachelini', page: 'https://www.pexels.com/photo/close-up-of-a-sack-of-brown-rice-5472000/' },
  'study-desk': { id: 6550408, photographer: 'Tima Miroshnichenko', page: 'https://www.pexels.com/photo/notebook-and-books-on-wooden-desk-6550408/' },
  'study-chair': { id: 13047847, photographer: 'Pexels User', page: 'https://www.pexels.com/photo/a-white-office-chair-beside-desk-with-computer-13047847/' },
  'active-auction': { id: 6159817, photographer: 'Marko Klaric', page: 'https://www.pexels.com/photo/black-laptop-beside-a-speaker-6159817/' },
  'ended-auction': { id: 35615323, photographer: 'Austin Briones', page: 'https://www.pexels.com/photo/mountain-bike-on-a-forest-path-35615323/' },
  tablet: { id: 8533349, photographer: 'Hanna Pad', page: 'https://www.pexels.com/photo/a-digital-tablet-on-the-table-8533349/' },
  blender: { id: 6605167, photographer: 'Kampus Production', page: 'https://www.pexels.com/photo/chef-using-blender-6605167/' },
  'sewing-machine': { id: 18181981, photographer: 'Ebru Doğan', page: 'https://www.pexels.com/photo/vintage-sewing-machine-in-a-tailors-workshop-18181981/' },
  'rental-2bed': { id: 11097671, photographer: 'Avinash Gumber', page: 'https://www.pexels.com/photo/a-cozy-living-room-with-couches-and-a-flat-screen-television-11097671/' },
  tomatoes: { id: 36096884, photographer: 'Paola Graphisme', page: 'https://www.pexels.com/photo/fresh-tomato-display-at-local-market-36096884/' },
  'rice-sack': { id: 5167396, photographer: 'Justin Brinkhoff', page: 'https://www.pexels.com/photo/white-rice-grains-on-white-sack-5167396/' },
  'mountain-bike': { id: 19131120, photographer: 'Jose Luis Umana', page: 'https://www.pexels.com/photo/man-cycling-on-mountain-bike-19131120/' },
  'baby-stroller': { id: 4965348, photographer: 'Yan Krukau', page: 'https://www.pexels.com/photo/baby-in-stroller-4965348/' },
  'dining-chairs': { id: 19093861, photographer: 'Mericimm', page: 'https://www.pexels.com/photo/wooden-chair-in-a-dining-room-19093861/' },
  corolla: { id: 5549340, photographer: 'Jonathan Borba', page: 'https://www.pexels.com/photo/hatchback-car-on-parking-lot-5549340/' },
  'tomatoes-household': { id: 25682816, photographer: 'Natalia S', page: 'https://www.pexels.com/photo/fresh-tomatoes-at-the-market-25682816/' },
  'eggs-wakiso': { id: 6846030, photographer: 'Tima Miroshnichenko', page: 'https://www.pexels.com/photo/close-up-photo-of-eggs-on-tray-6846030/' },
  'chairs-pair': { id: 35108893, photographer: 'Võ Châu', page: 'https://www.pexels.com/photo/minimalist-wooden-chair-and-table-interior-design-35108893/' },
  'revision-books': { id: 3747502, photographer: 'Polina Zimmerman', page: 'https://www.pexels.com/photo/books-piled-up-on-the-table-3747502/' },
};

function stockPhotoUrl(photoId) {
  return `https://images.pexels.com/photos/${photoId}/pexels-photo-${photoId}.jpeg?auto=compress&cs=tinysrgb&w=900`;
}

function databaseHost() {
  let host = process.env.DB_HOST || 'localhost';
  if (process.env.DATABASE_URL) host = new URL(process.env.DATABASE_URL).hostname;
  return host;
}

function assertSeedTarget() {
  const host = databaseHost();
  if (process.env.SHOWCASE_SEED_MODE === 'production') {
    if (process.env.NODE_ENV !== 'production')
      throw new Error('Production showcase seeding requires NODE_ENV=production');
    if (!process.argv.includes('--confirm-production'))
      throw new Error('Pass --confirm-production to seed the public production database');
    if (['localhost', '127.0.0.1', '::1'].includes(host))
      throw new Error(`Production showcase seeding refuses local database host ${host}`);
    if (!process.env.SHOWCASE_SEED_PASSWORD || process.env.SHOWCASE_SEED_PASSWORD.length < 16)
      throw new Error('Set SHOWCASE_SEED_PASSWORD to a private password of at least 16 characters');
    if (!process.env.SHOWCASE_ADMIN_PASSWORD || process.env.SHOWCASE_ADMIN_PASSWORD.length < 16)
      throw new Error('Set SHOWCASE_ADMIN_PASSWORD to a separate private password of at least 16 characters');
    return 'production';
  }
  if (process.env.NODE_ENV === 'production')
    throw new Error('Production seeding requires SHOWCASE_SEED_MODE=production and --confirm-production');
  if (!['localhost', '127.0.0.1', '::1'].includes(host))
    throw new Error(`Local showcase seeding refuses non-local database host ${host}`);
  if (!process.env.SHOWCASE_SEED_PASSWORD || process.env.SHOWCASE_SEED_PASSWORD.length < 12)
    throw new Error('Set SHOWCASE_SEED_PASSWORD to a local-only password of at least 12 characters');
  return 'local';
}

async function createListing(client, userIds, product) {
  const stockPhoto = STOCK_PHOTOS[product.key];
  if (!stockPhoto) throw new Error(`Missing stock photo for ${product.key}`);
  const result = await client.query(
    `INSERT INTO listings
      (user_id,title,description,price,category,condition,location,latitude,longitude,photos,status,is_auction,is_showcase)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true) RETURNING id`,
    [userIds[product.seller], product.title, product.description, product.price, product.category,
      product.condition, product.location, product.latitude, product.longitude,
      [stockPhotoUrl(stockPhoto.id)], product.status || 'active', Boolean(product.isAuction)]
  );
  return result.rows[0].id;
}

async function seedShowcase() {
  const target = assertSeedTarget();
  const passwordHash = await bcrypt.hash(process.env.SHOWCASE_SEED_PASSWORD, 12);
  const adminPasswordHash = target === 'production'
    ? await bcrypt.hash(process.env.SHOWCASE_ADMIN_PASSWORD, 12)
    : passwordHash;
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const emails = SHOWCASE_USERS.map(user => user.email);
    emails.push('operations@alsellmarketplace.com');
    if (target === 'production') {
      const existingUsers = await client.query('SELECT email FROM users WHERE email=ANY($1)', [emails]);
      if (existingUsers.rows.length) {
        throw new Error(`Refusing to overwrite existing accounts: ${existingUsers.rows.map(row => row.email).join(', ')}`);
      }
      const existingShowcase = await client.query('SELECT COUNT(*) FROM listings WHERE is_showcase=true');
      if (Number(existingShowcase.rows[0].count) > 0)
        throw new Error('Showcase listings already exist; production seed is one-time and will not reset them');
    }
    const priorUsers = target === 'local'
      ? await client.query('SELECT id FROM users WHERE email=ANY($1)', [emails])
      : { rows: [] };
    const priorIds = priorUsers.rows.map(row => row.id);
    if (priorIds.length) {
      const priorListings = await client.query('SELECT id FROM listings WHERE user_id=ANY($1)', [priorIds]);
      const listingIds = priorListings.rows.map(row => row.id);
      const priorBundles = await client.query('SELECT id FROM bundles WHERE seller_id=ANY($1)', [priorIds]);
      const bundleIds = priorBundles.rows.map(row => row.id);
      const priorAuctions = listingIds.length
        ? await client.query('SELECT id FROM auctions WHERE listing_id=ANY($1)', [listingIds])
        : { rows: [] };
      const auctionIds = priorAuctions.rows.map(row => row.id);
      const priorOffers = await client.query(
        `SELECT id FROM offers WHERE buyer_id=ANY($1)
           OR listing_id=ANY($2) OR bundle_id=ANY($3)`,
        [priorIds, listingIds, bundleIds]
      );
      const offerIds = priorOffers.rows.map(row => row.id);
      if (offerIds.length) await client.query('DELETE FROM messages WHERE offer_id=ANY($1)', [offerIds]);
      await client.query('DELETE FROM offers WHERE buyer_id=ANY($1) OR listing_id=ANY($2) OR bundle_id=ANY($3)', [priorIds, listingIds, bundleIds]);
      await client.query('DELETE FROM reviews WHERE reviewer_id=ANY($1) OR seller_id=ANY($1) OR listing_id=ANY($2)', [priorIds, listingIds]);
      await client.query('DELETE FROM favourites WHERE user_id=ANY($1) OR listing_id=ANY($2)', [priorIds, listingIds]);
      await client.query('DELETE FROM reports WHERE reporter_id=ANY($1) OR reported_user_id=ANY($1) OR listing_id=ANY($2)', [priorIds, listingIds]);
      await client.query('DELETE FROM boosts WHERE user_id=ANY($1) OR listing_id=ANY($2)', [priorIds, listingIds]);
      await client.query('DELETE FROM bids WHERE bidder_id=ANY($1) OR auction_id=ANY($2)', [priorIds, auctionIds]);
      if (listingIds.length) await client.query('DELETE FROM auctions WHERE listing_id=ANY($1)', [listingIds]);
      await client.query('DELETE FROM bundle_items WHERE bundle_id=ANY($1) OR listing_id=ANY($2)', [bundleIds, listingIds]);
      await client.query('DELETE FROM bundles WHERE seller_id=ANY($1)', [priorIds]);
      await client.query('DELETE FROM trust_scores WHERE user_id=ANY($1)', [priorIds]);
      await client.query('DELETE FROM two_factor_auth WHERE user_id=ANY($1)', [priorIds]);
      await client.query('DELETE FROM device_fingerprints WHERE user_id=ANY($1)', [priorIds]);
      await client.query('DELETE FROM login_history WHERE user_id=ANY($1)', [priorIds]);
      await client.query('DELETE FROM admin_log WHERE admin_id=ANY($1) OR target_user_id=ANY($1)', [priorIds]);
      await client.query('DELETE FROM auth_handoffs WHERE user_id=ANY($1)', [priorIds]);
      await client.query('DELETE FROM notifications WHERE user_id=ANY($1)', [priorIds]);
      if (listingIds.length) await client.query('DELETE FROM listings WHERE id=ANY($1)', [listingIds]);
    }

    const userIds = {};
    for (const user of SHOWCASE_USERS) {
      const userSql = target === 'production'
        ? `INSERT INTO users (email,username,password_hash,is_verified,is_showcase)
           VALUES ($1,$2,$3,false,true) ON CONFLICT (email) DO NOTHING RETURNING id`
        : `INSERT INTO users (email,username,password_hash,is_verified,is_showcase)
           VALUES ($1,$2,$3,false,true)
           ON CONFLICT (email) DO UPDATE SET username=EXCLUDED.username,
             password_hash=EXCLUDED.password_hash,is_verified=false,role='user',is_showcase=true
           RETURNING id`;
      const result = await client.query(userSql, [user.email, user.username, passwordHash]);
      if (!result.rows.length) throw new Error(`Account ${user.email} already exists; refusing to modify it`);
      userIds[user.key] = result.rows[0].id;
    }

    // Keep the local management console separate from seller identities.
    const adminSql = target === 'production'
      ? `INSERT INTO users (email,username,password_hash,is_verified,role,is_showcase)
         VALUES ($1,$2,$3,true,'superadmin',true) ON CONFLICT (email) DO NOTHING RETURNING id`
      : `INSERT INTO users (email,username,password_hash,is_verified,role,is_showcase)
         VALUES ($1,$2,$3,true,'superadmin',true)
         ON CONFLICT (email) DO UPDATE SET username=EXCLUDED.username,
           password_hash=EXCLUDED.password_hash,is_verified=true,role='superadmin',is_showcase=true
         RETURNING id`;
    const adminResult = await client.query(adminSql,
      ['operations@alsellmarketplace.com', 'AlSell Operations', adminPasswordHash]);
    if (!adminResult.rows.length)
      throw new Error('The operations account already exists; refusing to modify it');

    const ids = {};
    for (const product of PRODUCTS) ids[product.key] = await createListing(client, userIds, product);

    const bundle = await client.query(
      `INSERT INTO bundles (seller_id,title,description,bundle_price,status)
       VALUES ($1,'Kireka sitting room pair','Pair the handmade dining set with the three-seat sofa. Payment and collection or delivery are arranged directly with the seller.',1450000,'active')
       RETURNING id`, [userIds.home]
    );
    const bundleId = bundle.rows[0].id;
    await client.query('INSERT INTO bundle_items (bundle_id,listing_id) VALUES ($1,$2),($1,$3)',
      [bundleId, ids.dining, ids.sofa]);

    const completedBundle = await client.query(
      `INSERT INTO bundles (seller_id,title,description,bundle_price,status)
       VALUES ($1,'Study Corner set','A completed set with a solid wood desk and ergonomic chair.',450000,'inactive') RETURNING id`,
      [userIds.home]
    );
    const completedBundleId = completedBundle.rows[0].id;
    await client.query('INSERT INTO bundle_items (bundle_id,listing_id) VALUES ($1,$2),($1,$3)',
      [completedBundleId, ids['study-desk'], ids['study-chair']]);

    const offerIds = {};
    const offerRows = [
      { key: 'galaxy-pending', listing: 'galaxy', buyer: 'amina', amount: 620000, status: 'pending' },
      { key: 'solar-countered', listing: 'solar', buyer: 'david', amount: 1080000, status: 'countered' },
      { key: 'reserved-accepted', listing: 'reserved', buyer: 'david', amount: 390000, status: 'accepted' },
      { key: 'rice-completed', listing: 'sold', buyer: 'amina', amount: 95000, status: 'accepted' },
      { key: 'bundle-pending', listing: 'dining', buyer: 'david', amount: 1375000, status: 'pending', bundleId },
      { key: 'bundle-completed', listing: 'study-desk', buyer: 'amina', amount: 450000, status: 'accepted', bundleId: completedBundleId },
    ];
    for (const offer of offerRows) {
      const result = await client.query(
        `INSERT INTO offers (listing_id,buyer_id,amount,status,bundle_id,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,NOW() - INTERVAL '2 hours',NOW() - INTERVAL '20 minutes') RETURNING id`,
        [ids[offer.listing], userIds[offer.buyer], offer.amount, offer.status, offer.bundleId || null]
      );
      offerIds[offer.key] = result.rows[0].id;
    }

    await client.query(
      `INSERT INTO messages (offer_id,sender_id,body,sent_at) VALUES
       ($1,$2,'Hi, I can meet in Ntinda this afternoon. Is the price negotiable? ',NOW() - INTERVAL '2 hours'),
       ($1,$3,'Yes, I can consider a fair offer after you inspect it.',NOW() - INTERVAL '90 minutes'),
       ($4,$3,'Thanks for your offer. I can meet you halfway at UGX 1,100,000.',NOW() - INTERVAL '20 minutes'),
       ($5,$2,'The set is still available. Let me know if you want both items.',NOW() - INTERVAL '2 hours')`,
      [offerIds['galaxy-pending'], userIds.amina, userIds.tech, offerIds['solar-countered'], offerIds['bundle-pending']]
    );

    await client.query('INSERT INTO favourites (user_id,listing_id,price_at_save) VALUES ($1,$2,$3),($1,$4,$5)',
      [userIds.amina, ids.galaxy, 720000, ids.vitz, 24000000]);

    const activeAuction = await client.query(
      `INSERT INTO auctions (listing_id,starting_price,reserve_price,current_price,ends_at,status)
       VALUES ($1,160000,195000,180000,NOW() + INTERVAL '36 hours','active') RETURNING id`,
      [ids['active-auction']]
    );
    await client.query('INSERT INTO bids (auction_id,bidder_id,amount,created_at) VALUES ($1,$2,170000,NOW()-INTERVAL \'2 hours\'),($1,$3,180000,NOW()-INTERVAL \'20 minutes\')',
      [activeAuction.rows[0].id, userIds.amina, userIds.david]);

    const endedAuction = await client.query(
      `INSERT INTO auctions (listing_id,starting_price,reserve_price,current_price,ends_at,status,winner_id)
       VALUES ($1,400000,450000,480000,NOW() - INTERVAL '1 day','ended',$2) RETURNING id`,
      [ids['ended-auction'], userIds.amina]
    );
    await client.query('INSERT INTO bids (auction_id,bidder_id,amount,created_at) VALUES ($1,$2,480000,NOW()-INTERVAL \'1 day\')',
      [endedAuction.rows[0].id, userIds.amina]);
    const auctionOffer = await client.query(
      `INSERT INTO offers (listing_id,buyer_id,amount,status,created_at,updated_at)
       VALUES ($1,$2,480000,'accepted',NOW()-INTERVAL '1 day',NOW()-INTERVAL '1 day') RETURNING id`,
      [ids['ended-auction'], userIds.amina]
    );
    await client.query('INSERT INTO messages (offer_id,sender_id,body) VALUES ($1,$2,$3)',
      [auctionOffer.rows[0].id, userIds.tech, 'Congratulations. Message me here to coordinate inspection and handover.']);

    await client.query(
      `INSERT INTO reviews (reviewer_id,seller_id,listing_id,rating,comment) VALUES
       ($1,$2,$3,5,'Item matched the description and collection was straightforward.'),
       ($4,$5,$6,4,'Friendly seller and clear communication.')`,
      [userIds.amina, userIds.fresh, ids.sold, userIds.amina, userIds.home, ids['study-desk']]
    );
    await client.query(
      `UPDATE users SET rating_avg=(SELECT AVG(rating) FROM reviews WHERE seller_id=users.id),
         rating_count=(SELECT COUNT(*) FROM reviews WHERE seller_id=users.id)
       WHERE id=ANY($1)`, [[userIds.tech,userIds.home,userIds.fresh]]
    );

    const notices = [
      [userIds.amina,'offer_countered','Kampala Tech & Solar sent a counter offer on the solar kit'],
      [userIds.david,'new_offer','A buyer made an offer on the Galaxy phone'],
      [userIds.amina,'auction_won','You won the mountain bike auction. Arrange handover with the seller in chat.'],
      [userIds.fresh,'new_offer','A buyer made an offer on a farm listing'],
    ];
    for (const notice of notices)
      await client.query('INSERT INTO notifications (user_id,type,message) VALUES ($1,$2,$3)', notice);

    await client.query('COMMIT');
    console.log(`Created ${PRODUCTS.length} ${target} showcase listings with stock photos, two bundles, offer stages, auction states, chat, favourites, reviews, and notifications.`);
    console.log('Seller accounts: tech@alsellmarketplace.com, home@alsellmarketplace.com, fresh@alsellmarketplace.com');
    console.log('Management account: operations@alsellmarketplace.com');
    console.log('Buyer accounts: amina@alsellmarketplace.com, david@alsellmarketplace.com');
    console.log(target === 'production'
      ? 'Buyer and seller accounts use SHOWCASE_SEED_PASSWORD; management uses the separate SHOWCASE_ADMIN_PASSWORD.'
      : 'All local showcase accounts use SHOWCASE_SEED_PASSWORD.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
    await db.end();
  }
}

seedShowcase().catch(err => {
  console.error('Showcase seed failed:', err.message);
  process.exitCode = 1;
});
