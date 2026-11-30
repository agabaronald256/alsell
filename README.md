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
- `mobile/`: Expo and React Native app for Android and iOS; shares the Express API and PostgreSQL marketplace data with the web client.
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

7. To preview the mobile app on a phone, install Expo Go, connect the phone and computer to the same Wi-Fi, then run `npm start` from `mobile/` and scan the QR code. The app uses the Expo development host to reach the local API; set `EXPO_PUBLIC_API_URL` in `mobile/.env` only if automatic host detection does not match the computer's Wi-Fi address. See [mobile setup](mobile/README.md) for native build requirements.

6. Create an account in the marketplace. To grant that account admin access, run this once from `server/`:

   ```powershell
   npm run admin:promote -- your-email@example.com
   ```

### Local showcase catalogue

For a fuller local marketplace, set `SHOWCASE_SEED_PASSWORD` in `server/.env` to a local-only password with at least 12 characters, then run `npm run db:seed-showcase` from `server/`. The script refuses production mode and non-local database hosts. Re-running it refreshes only the dedicated `@alsellmarketplace.com` showcase accounts and their catalogue data.

  The catalogue contains 35 listings across Kampala, Wakiso, Entebbe, Jinja, Mbarara, Mpigi, and Gulu, including 30 active listings and reserved and sold examples. It covers all current marketplace categories, services, pending, countered, accepted, and completed offers, two bundles, a live auction and a completed auction, messages, favourites, reviews, notifications, and buyer purchase history. Profiles, listings, and transaction histories are fictional local showcase content; sellers are not marked verified. Each listing has a relevant illustrative Pexels stock photo, labelled in the marketplace. Stock photos do not verify an item's condition or availability. See [stock photo credits](server/scripts/stock-photo-credits.md).

Seller accounts: `tech@alsellmarketplace.com`, `home@alsellmarketplace.com`, and `fresh@alsellmarketplace.com`.

Buyer accounts: `amina@alsellmarketplace.com` and `david@alsellmarketplace.com`.

  All use the `SHOWCASE_SEED_PASSWORD` value. These accounts are for local development only.

## Environment variables

See [server/.env.example](server/.env.example), [client/.env.example](client/.env.example), and [dashboard/.env.example](dashboard/.env.example). The API accepts either `DATABASE_URL` or the individual `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` values.

The marketplace client uses `VITE_API_URL`, `VITE_SOCKET_URL`, and `VITE_DASHBOARD_URL`. The dashboard uses `VITE_API_URL`.
The mobile app uses `EXPO_PUBLIC_API_URL`; in development it can infer the API host from the Expo Metro server address.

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
