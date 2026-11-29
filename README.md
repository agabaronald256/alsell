# AlSell

AlSell is a Uganda-first peer-to-peer marketplace. Buyers browse local listings, make offers, chat with sellers, and coordinate payment and handover directly. Sellers manage listings, offers, bundles, auctions, and their shop activity.

## Current capabilities

- Browse listings by category; search by text; filter by condition, price, town or district, and nearby distance.
- Create, edit, pause, sell, or remove fixed-price listings with up to 10 photos.
- Make offers, negotiate with seller counters, and chat in an offer thread.
- Create discounted bundles and make one offer for the whole bundle.
- Run time-limited auctions with bids, reserve prices, and winner notifications.
- Save listings, receive in-app offer and price-drop notifications, report listings, and review sellers after a deal is marked sold.
- Use buyer, seller, and admin dashboards for activity and moderation.
- Upload listing photos through Cloudinary. Listing description and price suggestions use the optional Anthropic API.

Payment, escrow, and delivery are not processed inside AlSell. After accepting an offer or winning an auction, the buyer and seller arrange payment and pickup or delivery directly. The seller marks the listing sold after completing the handover.

## Architecture

- `client/`: React and Vite marketplace web app.
- `dashboard/`: React and Vite buyer, seller, and admin dashboard; runs on port 5174 in development.
- `server/`: Express API and Socket.IO server in one Node.js process.
- `server/db/`: PostgreSQL schema and optional listing seed script.
- `server/routes/`: API route modules for listings, offers, chat, bundles, auctions, trust, and moderation.

PostgreSQL is the source of truth. Search and nearby distance filtering run in SQL. Images are stored through Cloudinary. Socket.IO uses the same API server and authenticated offer participants.

## Local setup

Requirements: Node.js, npm, PostgreSQL, and Cloudinary credentials for photo uploads.

1. Create a PostgreSQL database named `alsell`.
2. Copy the environment examples:

   ```powershell
   Copy-Item server/.env.example server/.env
   Copy-Item client/.env.example client/.env
   Copy-Item dashboard/.env.example dashboard/.env
   ```

3. Set database credentials and a unique, long `JWT_SECRET` in `server/.env`. Set Google OAuth and Cloudinary values if those features are needed.
4. Install dependencies and create the schema:

   ```powershell
   cd server
   npm ci
   npm run db:migrate
   ```

5. In separate terminals, install and start the web apps:

   ```powershell
   cd client
   npm ci
   npm run dev
   ```

   ```powershell
   cd dashboard
   npm ci
   npm run dev
   ```

   The marketplace runs at `http://localhost:5173`, the dashboard at `http://localhost:5174`, and the API at `http://localhost:3000`.

6. Create an account in the marketplace. To grant that account admin access, run this once from `server/`:

   ```powershell
   npm run admin:promote -- your-email@example.com
   ```

Optional sample listings require an existing account, `SEED_USER_EMAIL`, and an Unsplash access key in `server/.env`. Run the seed script with `node db/seed.js` from `server/`.

## Environment variables

See [server/.env.example](server/.env.example), [client/.env.example](client/.env.example), and [dashboard/.env.example](dashboard/.env.example). The API accepts either `DATABASE_URL` or the individual `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` values.

The marketplace client uses `VITE_API_URL`, `VITE_SOCKET_URL`, and `VITE_DASHBOARD_URL`. The dashboard uses `VITE_API_URL`.

## Build commands

```powershell
cd client
npm run build
```

```powershell
cd dashboard
npm run build
```

Run `npm start` from `server/` to start the API in production.
