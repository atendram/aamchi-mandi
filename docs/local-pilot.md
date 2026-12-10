# Aamchi Mandi local pilot

## Review the staff panel design

Open [the design preview](http://127.0.0.1:3000/admin.html?preview=1) after starting the local server. The preview opens with sample data and requires no staff login. Try **Products → Add product**, **Banners → Edit**, **Campaigns → Edit** to see the sample basket, and **Customers → Create order**. The manual order flow can also be opened from **Orders → New order**. Try customer number `9000000001`, load the customer's address, add packs, and review the printable receipt. Preview changes stay in the current page session. Sign in through the standard staff panel to work with pilot data.

### Screen plan and remaining connections

| Screen | Layout and interaction | Remaining work |
| --- | --- | --- |
| Staff sign-in and help | Staff email and password with a visibility control, inline errors and steps for getting help from a store administrator. Open the assigned dispatch queue for delivery staff. | Add controlled password reset and session/account revocation before a public rollout. |
| Staff registration | Invite acceptance with name, work email, invitation code and password confirmation. Administration owns the role. | The invitation screen is a design preview. The pilot uses admin-created staff accounts. Live invites need single-use tokens, expirations, role assignment on the server and an audit trail. |
| Dashboard | Active work, low stock and COD to reconcile. Counts link to the relevant queue. | Add due-slot alerts and exception reports when there is enough operational data. |
| Orders and dispatch | Compact queue with search, fulfilment/payment filters, PIN, IST date and slot. Open a details drawer for lines, address, history and actions. Dispatch groups by slot and PIN. | Picking is a future state. Add zone names, capacity indicators, late delivery rules and bulk assignment when the workflow supports them. |
| Manual order and receipt | Look up a sample customer by mobile, load their address, add packs, check the total and open a print preview. | Add server-side customer lookup and idempotent manual checkout using the same stock, pricing and slot checks as online orders. Generate an invoice from the saved order after billing rules are confirmed. |
| Products and pricing | Search by name or SKU, review pack availability and computed prices. The price editor accepts rupees and sends paise. | The full product editor and media changes are previewed with sample data. Connect SKU, catalogue publishing, pack pricing history and media storage. |
| Inventory and waste | Review availability and reserved packs first, then open lot history or a focused receive or write-off dialog. See imminent and expired dates in one queue. | Current operations use a single dispatch store. Add per-location stock, reasoned count corrections and donation handoff records as needed. |
| Payments | Keep COD and fulfilment states separate. Open the order to reconcile cash or print its receipt. | Add provider-based payments and refund states when the provider workflow is configured. |
| Customers and support | Start from the recent customer list or order-linked cases. Keep contact details in authorised workflows. | Add verified customer accounts, cross-device history, a customer detail view and support ownership. |
| Banners and campaigns | Browse slides or campaign schedules, keep banner content separate from discounts in the design, and preview unsaved edits in the storefront renderer. Use IST for editing the schedule. | Banner ordering edits use sample data. Add independently persisted creative and promotion records, revision approval, schedule conflict handling and restore. |
| Coupons | Show the current pilot code and calculate the discount on a basket after festival offers. | Add authenticated creation, eligibility rules, usage limits and redemption reporting. |
| Settings and team | Show active delivery settings and link to staff management. | Add permissioned edits and history for delivery zones, slot capacity, support contacts and notifications. |

Use the existing campaign designer for rich copy, themed artwork, upload and decoration previews. Keep outbound promotional messages as their own workflow with audience choice and explicit send approval. Campaign publication does not send messages.

The pilot runs the existing storefront and the staff panel from a single dependency-free Node.js process with SQLite. The earlier [backend plan](backend-plan.md) remains the proposed .NET and SQL Server architecture. The local implementation uses the available Node.js 24 runtime and stores integer paise, UTC event timestamps and India-local business dates.

## Operating the first delivery zone

| Role | Daily work |
| --- | --- |
| Admin | Create individual staff accounts, review the delivery and COD dashboard, and manage campaigns and operations. |
| Maintainer | Receive lots, update prices, log write-offs, review recent customers and orders, pack and assign deliveries, reconcile cash and reply to support cases. |
| Delivery | View assigned orders, dispatch packed orders, record failed attempts with a reason and confirm delivered orders with cash collected. |

1. Receive stock by fixed pack size with a supplier reference and use-by date. Keep separate lots for each receipt. The picker allocates the earliest eligible use-by date first. Update the stock ledger when produce is spoiled, damaged, expired or donated. The UNECE guidance also recommends checking quality on arrival and maintaining suitable conditions through handling and transport. [UNECE produce handling guide](https://unece.org/sites/default/files/2023-07/ECE_TRADE_470_E_web.pdf)
2. Assign one owner to the packing queue and one person to reconcile the driver's cash at the end of each route. A failed delivery goes back to the packing queue or is cancelled with a stock write-off. Inspect returned produce. Use a new lot only when the team independently confirms its suitability and traceability.
3. Start with the two morning delivery dates offered by checkout. The pilot permits 20 orders per date across the configured PIN codes. Set `MANDI_DELIVERY_PINS` to a comma-separated list before starting the server. Confirm promised routes and pack capacity before expanding coverage.
4. Handle missing or damaged items through the order's support case. Use the case reply field to record what the customer should expect. Record a staff-approved resolution before introducing substitutions, partial refunds or credits. Fixed packs simplify picking and billing while the team learns its actual short-fill rate.
5. Review available packs and use-by dates each morning. Use the waste report to spot repeated loss by product and reason. Prioritize quality checks and smaller receipts for fast-spoiling lines. Donate only through an approved process for suitable produce. [FAO post-harvest quality guidance](https://www.fao.org/4/y5431e/y5431e04.htm)

## Checkout and API

The customer can checkout as a guest and return to their orders, receipts and support cases in the same browser. The cart, favourites, profile and saved addresses continue to use browser storage. Use sample customer details during local testing. Clearing the browser cookie removes access to that guest's server-side history.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/storefront` | Current catalogue prices, pack stock, published campaigns and delivery dates |
| `GET /api/v1/orders` and `POST /api/v1/orders` | Guest order history and COD checkout |
| `GET /api/v1/orders/:id/receipt` | Owned order snapshot and payment state |
| `POST /api/v1/support`, `GET /api/v1/orders/:id/support` | Create and follow an order case |
| `POST /api/v1/login`, `GET /api/v1/session`, `POST /api/v1/logout` | Staff session lifecycle |
| `GET /api/v1/staff` | Role-scoped operations data |
| `POST /api/v1/staff/:resource` | Validated staff actions for orders, lots, waste, products, tickets, campaigns and users |

Use `application/json` and send POSTs from the same origin. Checkout submits pack IDs, weights and quantities, shipping address, slot date, optional coupon, the reviewed total and a request ID. The server recalculates the total, checks capacity and stock, and reserves stock in the same transaction that stores the order. Reusing the same request ID and payload returns the original result. The order stores its own pack pricing and delivery snapshot. The printable order receipt is a pilot order record. Business invoice numbering and tax configuration need a confirmed billing workflow.

## Campaign slider

The homepage uses the existing manually controlled slider. The server returns enabled campaigns within their schedules, ordered by priority and then ID. The everyday slide follows the campaigns. The Christmas promotion and Fruit picks are seeded examples. Fruit picks links to the fruits category. Use the Campaigns panel to edit copy, schedule a promotion, pick products, or uncheck Published to pause it. The first eligible percentage discount wins for each pack. The existing sample MANDI10 coupon is applied against merchandise after the offer.

For a small team, feature oranges and bananas on the Fruit picks slide. Keep it editorial during the shop-wide Christmas discount. Consider a targeted fruit offer after Christmas once you know pack margins and reliable availability. Keep family baskets and sabzi kits as prepacked inventory in the pilot. Introduce component-level stock when you start assembling those bundles against live orders.

## Public launch sequencing

- Keep the pilot on loopback. Staff passwords are salted and hashed, session tokens are hashed in storage, role and order ownership checks run on the server, and browser writes require the local origin. Before exposing the app, add HTTPS, secure cookies, staff account recovery and revocation, MFA for admins, production request limits, operational monitoring and a retention policy for customer data.
- Keep the database on persistent local storage. Use a SQLite-aware backup or a clean shutdown before copying the database, and verify a restore before taking live orders. Add pagination and operational filters as queues grow. Plan a migration when multiple application instances or warehouses require shared concurrency.
- Add verified customer sign-in and cross-device history, configurable delivery zones and slot cutoffs, pick lists, substitution consent, and a proper returns and refund workflow as team volume warrants. Confirm invoice rules and tax setup before issuing business invoices.
- Integrate online payments after the COD workflow reconciles reliably. Create payment attempts server-side and validate signed provider webhooks against the raw request body. Deduplicate events and handle out-of-order notifications, failed payments and refunds as reconciliation cases. [Razorpay webhook validation guide](https://github.com/razorpay/markdown-docs/blob/master/webhooks/validate-test.md)
