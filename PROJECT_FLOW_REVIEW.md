# AlSell product flow review

**Review date:** 2 December 2026  
**Scope:** Marketplace web, React Native app, buyer/seller/admin workspaces, API and Coolify deployment source.

This review separates what the repository currently implements from the experience AlSell should deliver. It is based on the source, project README and deployment configuration. Production database changes and end-to-end phone testing were not performed in this review.

## Product direction

AlSell is a Uganda-first, multi-sided marketplace. The product promise is that a person can discover something nearby, assess it with confidence, contact the right seller, agree terms, and complete a handover. Posting and managing an item should feel equally clear. The mobile app and website should use the same accounts and listings through the API, while each interface follows its platform conventions.

The repository currently describes payment and delivery as arrangements between buyer and seller. That is a deliberate product boundary to communicate clearly until AlSell builds supported payment, delivery, dispute and refund operations.

## Current journeys and target journeys

| Journey | Current implementation | Target flow |
| --- | --- | --- |
| Browse and discover | Website and Android app fetch the same API listings. Search, categories and some filters exist. Listing photos are stored as URLs. | Fast browse first; useful location/category filters; accurate result counts; visible loading, empty and retry states; listing details that explain condition, seller history and handover options. |
| Create a listing | Web has a multi-step form, required condition, device location, map pin, reverse-geocoded area, photos and active/pending/draft status. Mobile has listing creation, photos, condition, status and device location, but not the same map-pin workflow. | One clear creation path in both clients: add photos, describe item, set price and condition, choose a place, preview, choose publish/draft/review, confirm the resulting state. Never silently duplicate on a retry. |
| Manage listings | Seller workspace exposes listing status actions and edits. Its listing API query contained a favourite-count column that does not exist in the current schema. | Seller entry visible to every account; statuses filter across all pages; useful performance signals; recoverable errors; clear next action for empty accounts; seller can safely pause, edit, publish or remove an eligible item. |
| Contact and negotiate | API has offers, counters, messages, bundles and auctions. README says payment and handover are arranged directly. | Every offer has an explicit state and next action; both parties see the same negotiation history; accepted/expired/withdrawn states are unambiguous; final handover and review steps close the loop. |
| Buyer account | Buyer workspace has activity, offers, bids, saved items, purchases and reviews. | Buyer lands in a useful overview and can move between activity and saved items without guessing a portal URL. |
| Staff operations | Roles include superadmin, moderator and staff. Analytics and audit log are superadmin-only, but role routing previously sent every admin to analytics. | Navigation and landing routes match actual permission; moderation queues provide enough context and safe actions; important changes are audited. |
| Mobile app | Expo/React Native app shares the production API and account data. It is a distinct mobile interface, not a wrapper around the website. The README lists browse, search, saved items, offers and listing creation; it does not claim full dashboard parity. | Feature parity for core marketplace tasks, with mobile-native interactions. Seller operations, buyer history, messaging and moderation need an explicit parity plan and acceptance criteria. |

## Findings addressed in this change set

- **Photo rendering on Android:** API listing photos are relative `/uploads/...` paths. React Native needs absolute image URLs. Added a resolver and applied it to listing cards and the multi-photo detail gallery.
- **Duplicate listing submissions:** Added request IDs with a database uniqueness guard for normal listing creation. Web and mobile now submit retry-safe IDs; the web fallback now always has the API's required UUID v4 shape.
- **Existing duplicate records:** The reported duplicate products are separate rows in PostgreSQL, not one row rendered twice. Idempotency prevents a repeat but does not merge existing rows. The seller can remove an eligible duplicate from the seller listings page after deploying this change.
- **Seller listings API failure:** Replaced a count over nonexistent `favourites.id` with a count by `listing_id`. Seller status filtering now runs in the API, with pagination, retries and stale-request protection in the screen.
- **Trust page crash:** The trust endpoint returns a structured level and differently named score fields. The screen now reads that shape and uses the actual 90-point score maximum.
- **Portal entry and role routing:** Buyer and seller workspaces are now available from a shared responsive portal shell. Only superadmins enter analytics; staff and moderators land on permitted operations.
- **Startup payload:** Dashboard pages are split by route; charts load only when the analytics page is opened. The marketplace map and listing dialogs load only when needed.
- **Map flow:** A selected map point updates coordinates and the location field through reverse geocoding. Manual edits clear old coordinates so a stale pin cannot silently disagree with the text location.

## Architecture observations

- The current deployment is a small, understandable Compose system: Nginx serves both web bundles and proxies API, uploads and Socket.IO; one Express process serves API/realtime; PostgreSQL is the source of truth; Cloudinary handles listing images when configured.
- The web and mobile clients share domain data through the API, but do not share UI components. That is appropriate for native UX; shared API response contracts and acceptance scenarios are the right parity boundary.
- The backend is currently a modular monolith. For a one-person team deploying weekly, keep it that way while making route/service boundaries, migrations, permissions and operational checks reliable. Splitting services now would increase deployment and debugging cost without a demonstrated scaling need.
- The deployment Dockerfile runs the schema migration at API startup. Keep migrations additive and backward compatible with the currently running app; schema changes must be reviewed alongside rollback behavior.

## Release gates and next sequence

1. **Close the core listing loop:** Deploy the current source, confirm the additive migration, exercise create/edit/pause/publish/remove on one account, verify the same listing and photos in web and Android, and remove the accidental duplicate from the seller workspace. Confirm the live result after Coolify finishes; a local build does not deploy itself.
2. **Close buyer/seller transactions:** Walk a real account through offer, counter, chat, accept, sold, buyer purchase history and review. Define and validate state transitions for offers, auctions and bundles, including retries and two users acting at once.
3. **Finish mobile parity deliberately:** Build a capability matrix from web and mobile journeys. Prioritize account recovery, offer conversation, seller listing management and buyer activity. Keep mobile-native layouts; parity means equivalent tasks and data, not identical pixels.
4. **Production operations:** Replace Express session `MemoryStore` (the production startup log warns that it leaks memory and does not scale) with a durable store or remove server sessions where stateless authentication is sufficient. Add an operational health/backup/restore routine and verify uploaded-image persistence across redeploys.
5. **Build Ask AlSell as a product capability:** Start with grounded discovery over current listings (availability, location, price and category), then listing assistance. Keep access control, factual answers and API actions deterministic; the model should explain and help, while trusted server logic owns changes and transactions.

## Verification performed

- Marketplace Vite production build and ESLint pass. The initial JS bundle is now about 304 KB minified (88 KB gzip); the map is in a separate 153 KB chunk.
- Dashboard Vite production build and ESLint pass. The initial JS bundle is about 249 KB minified (79 KB gzip); chart code is split into an on-demand chunk.
- Mobile TypeScript `tsc --noEmit` passes. Android `arm64-v8a` release build succeeds and the APK signature verifies.
- API route syntax checks and `git diff --check` pass.
- No production data was edited, no code was pushed, and no Coolify deployment was triggered. The local APK uses the Android debug signing key, so it is suitable for sideloading but not Google Play distribution.
