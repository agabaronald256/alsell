# Deploy AlSell with Coolify

This stack serves the marketplace at `https://alsel.netivon.com`, the management dashboard at `/dashboard`, and the API at `/api` on the same HTTPS origin. Nginx forwards API, upload, and Socket.IO traffic to the private API container. PostgreSQL has no public port and stores data in a named volume.

## Before deployment

1. Secure the Coolify control panel on its own hostname before entering credentials. A suitable record is `coolify.netivon.com` → the VPS IP; then set Coolify's instance URL to `https://coolify.netivon.com`. Do not reuse the marketplace hostname for the control panel.
2. Add this repository to Coolify as a Git-based Docker Compose application.
3. Set the repository root as the Base Directory and `docker-compose.coolify.yml` as the Compose file.
4. Add these required Coolify variables:
   - `POSTGRES_PASSWORD`: a new, unique database password.
   - `JWT_SECRET`: a separate random secret of at least 32 bytes.
5. Set the optional values needed for enabled features:
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` for listing photo uploads.
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` for Google sign-in. Register `https://alsel.netivon.com/api/auth/google/callback` as the authorized callback URL.
   - `ANTHROPIC_API_KEY` for AI listing assistance.
6. Add `https://alsel.netivon.com:8080` to the `web` service's Domains in Coolify. Add `https://www.alsel.netivon.com:8080` as a redirect to the main hostname. Keep Coolify's managed proxy labels enabled so it can issue HTTPS certificates.
7. Deploy. The API runs the schema setup before starting. Check `https://alsel.netivon.com/api/health`, then sign in at `https://alsel.netivon.com/dashboard/`.

## Publish the showcase catalogue (optional)

The first public listings can be created from the curated AlSell showcase set. The storefront labels every showcase listing and displays a clear notice; buyer, seller, and management dashboards identify showcase accounts and activity. These are preview records, not verified seller inventory.

To seed them once in production:

1. In Coolify, add these three variables to the API service and mark both passwords as secrets:
   - `SHOWCASE_SEED_MODE=production`
   - `SHOWCASE_SEED_PASSWORD`: a private password (at least 16 characters) for the buyer and seller accounts.
   - `SHOWCASE_ADMIN_PASSWORD`: a different private password (at least 16 characters) for `operations@alsellmarketplace.com`.
2. Deploy the Compose application so these values reach the API container.
3. In the API service terminal, run `node scripts/seedShowcase.js --confirm-production` from `/app/server`.
4. Confirm the output reports 35 production showcase listings. Remove all three temporary seed variables from Coolify and redeploy. Account passwords remain stored as hashes in PostgreSQL.

The production seed is insert-only: it refuses to overwrite any matching user account and refuses to run again after showcase listings exist. Do not use the local seeder against production without the explicit production mode and confirmation flag.

## Persistent data and operations

- Keep the `alsell_postgres_data` volume attached when redeploying. Do not remove it during routine cleanup.
- The API and database are only reachable on the Compose network; only the `web` service receives public traffic through Coolify.
- Back up PostgreSQL through Coolify or a scheduled `pg_dump` stored outside this VPS, and test restoring a backup before relying on it.
- The mobile app should use `https://alsel.netivon.com/api` in its production build. A rebuilt local APK currently points to the development PC's Wi-Fi address.
- The Compose application and source changes must be pushed to the GitHub branch selected in Coolify before the first Git-based deployment.
