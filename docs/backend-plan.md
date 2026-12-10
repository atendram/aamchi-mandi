# Aamchi Mandi backend plan

## Stack and ownership

Use **C# with ASP.NET Core Web API on .NET 10 LTS, EF Core 10 and SQL Server**. The stack fits the team's C# and T-SQL experience, and the API can serve the current storefront and the Android app. .NET 10 LTS support is scheduled through 14 November 2028. Keep Visual Studio 2022 for existing solutions and use Visual Studio 2026 or the .NET 10 SDK CLI with your editor for this backend.

Run one API application with clear modules for catalogue, inventory, marketing, checkout and fulfilment. Use one SQL database and a background worker for expiring reservations and delivering queued notifications. Azure SQL Database is a managed option if its pricing and recovery settings fit the budget. Use object storage and a CDN for product and campaign images. Keep development, staging and production databases and credentials separate. Select an Indian hosting region based on measured latency and budget.

The admin screens should let staff edit prices and stock, schedule a campaign with the existing banner and festival options, create coupons, configure delivery zones and slots, and manage orders. Give marketing access to campaigns and discounts and operations access to stock and order fulfilment. Audit each publish, stock adjustment, coupon edit and manual order transition. Keep public banner content and checkout promotion rules independently versioned, with an optional link from the banner to the rule. Preview rich text with approved formatting, validate uploaded images and sanitize HTML before serving.

## Checkout flow

1. The storefront requests catalogue, active campaign and availability through `/api/v1`. Public responses can be cached with expiration at the next price or campaign boundary. Cart, account and order responses are private.
2. Customers modify variants and quantities through the cart endpoints. Use an authenticated identity or an opaque signed guest cart cookie. Merge the cart and recalculate when the customer signs in.
3. `PUT /api/v1/carts/{id}/coupon` and `DELETE /api/v1/carts/{id}/coupon` return server-computed cart totals. A coupon check on the cart is a quote. `POST /api/v1/checkout/quote` also validates the delivery address, zone and slot. Return item, promotion, coupon, delivery and tax amounts as applicable, along with an expiry and a quote identifier bound to that cart.
4. `POST /api/v1/orders` takes the accepted quote and an idempotency key. Recalculate or verify versioned price and rule inputs in the transaction. Return a fresh quote for review if the amount changes. Reserve stock, a slot and coupon capacity atomically, save the order and snapshots, and enqueue an outbox event. A repeated request with the same key and input returns the original result. A different payload under the same key returns a conflict.
5. Start the pilot with cash on delivery if suitable. An online payment phase can create a pending order, initialize payment outside the order transaction and process signed provider webhooks on the server. Expiry releases stock, slots and coupon usage. A late payment after expiry enters reconciliation for recovery or refund without reviving unavailable stock.
6. Fulfilment moves the order through confirmed, picking, packed, out for delivery and delivered. Cancellation and partial fulfilment update related reservations and adjustments and keep an audit trail. Support staff can find the order using a public order reference and see the relevant timeline.

## Coupon and pricing rules

Proposed launch default is one coupon per order. Each coupon defines code, active window, eligible items or categories, minimum spend, amount or percentage, cap, stacking with festival offers, and total and per-customer limits. Mark whether it requires sign-in. For coupons that limit use per customer, enforce that limit against a verified account. The browser demo's `MANDI10` is sample data.

Calculate in integer paise using one agreed rounding rule. Apply automatic offers first, then calculate the coupon on eligible merchandise after those offers. Apply the free-delivery threshold on merchandise after all discounts unless the business chooses a different rule before launch. Define how any applicable tax and delivery charges interact with each discount. Allocate a coupon across eligible lines proportionally with deterministic paise remainder handling, so partial cancellations and refunds reconcile to the original total. Save the pricing basis and discount allocations alongside each order.

Store timestamps in UTC. Admins schedule in Asia/Kolkata and dates convert to UTC when saved. Evaluate time windows as inclusive start and exclusive end. An admin should be able to pause a coupon immediately and see active reservations versus paid or confirmed redemptions. Count valid holds when checking capacity. Settle on order confirmation and release on expiry. Define before launch whether a cancellation restores a used coupon.

## Database tables

Use SQL schemas to group ownership. Store customers separately from the historical delivery address snapshot. Start with fixed-weight variants such as 250 g, 500 g and 1 kg, and count stock in packs. Before introducing loose weighing, define billing and reconciliation for the difference between ordered and packed weight.

| Schema | Tables and key fields |
| --- | --- |
| `auth` | ASP.NET Identity tables for users, roles, claims and logins. `CustomerProfiles` references the Identity user. `CustomerAddresses` stores customer ID, recipient and approved delivery fields. |
| `catalog` | `Categories` with parent and unique slug. `Products` with slug, name and status. `ProductCategories` maps products to categories. `ProductVariants` stores unique SKU, product ID, pack grams and active flag. `VariantPrices` stores variant ID, price paise, version and effective window. `MediaAssets` stores object keys and alt text. `ProductMedia` maps product and media asset with a sort order. |
| `stock` | `Locations` identifies each dispatch location. `InventoryBalances` stores on-hand and reserved packs per location and variant. `InventoryMovements` is the append-only ledger for receipts, corrections and dispatches. `InventoryReservations` stores order, variant, quantity, status and expiry. Add inventory lot and expiry tracking if the first warehouse requires it. |
| `delivery` | `ServiceZones` and `ZonePostalCodes` map deliverable postcodes to a zone. `DeliverySlots` stores zone, time window, cutoff and capacity. `SlotReservations` records capacity held or used by each order. `Deliveries` stores assignment, status and dispatch and delivery timestamps. |
| `commerce` | `Carts` stores customer or guest key, status, entered coupon and concurrency version. `CartItems` has one row per cart and variant. `Orders` stores order reference, customer, slot and separate merchandise, discount, delivery, tax and payable totals. `OrderItems` snapshots SKU, name, weight, price and quantity. `OrderAddresses` snapshots the recipient and delivery address. `OrderAdjustments` stores line/header discount, fee or correction entries with rule references. `OrderStatusHistory` stores changes and actor. `IdempotencyKeys` stores scope, key, request hash and result order ID. `WishlistItems` maps customers to products for the Rozana list. |
| `payments` | `Payments` links each payment attempt or COD collection to an order, amount, method and state. Add `PaymentEvents` keyed by provider and event ID, and `Refunds` with amount, reason, status and provider reference when online payments ship. Keep payment state separate from fulfilment. |
| `promotions` | `Campaigns` holds festival name, schedule, status and active revision. `CampaignRevisions` holds heading, description, theme, banner asset and offer text. `Promotions` holds versioned discount rules, schedule, priority and stacking. `PromotionTargets` maps rules to variants or categories. `Coupons` has unique normalized code, rule ID, caps and status. `CouponRedemptions` has coupon ID, customer ID, order ID, state, discount amount and hold expiry. |
| `ops` | `OutboxMessages` stores event ID, type, payload, next attempt and delivery state. `AdminAuditLog` records the actor, action, entity and timestamp. Add `SupportTickets` and `SupportTicketUpdates` once WhatsApp enquiries need assignment and history in admin. |

Enforce unique normalized coupon codes, SKUs, order references, cart/variant combinations, coupon/order pairs and scoped idempotency keys. Use a filtered unique index for an active cart per identity if the business uses one cart. Enforce nonnegative stock and amounts where applicable, positive item quantities and a valid slot capacity. Use foreign keys and retain order snapshots even after catalogue changes. Index orders by customer and creation date, reservations by status and expiry, coupon redemptions by coupon, customer and state, and outbox messages by state and next attempt. Use concurrency tokens for edits such as cart and admin publishing.

## Stored procedures

| Procedure | Inputs and responsibility |
| --- | --- |
| `commerce.usp_CreateOrder` | Cart ID, actor, idempotency key, request hash and server quote/version inputs. Owns the short transaction for validating versions and capacity, writing the order, holds and event. Returns the same order for a replay, or a typed stale-price, stock, slot or coupon conflict. |
| `stock.usp_RecordMovement` | Location, SKU, signed delta, reason, actor and unique movement reference. Updates balances with ledger history and refuses any adjustment below reserved stock. |
| `commerce.usp_ExpireHolds` | UTC cutoff and batch size. Releases expired pending orders, stock, slot and coupon holds together. Condition updates on current state so reruns or competing payment callbacks have one effect. |
| `commerce.usp_TransitionOrder` | Order ID, expected state, target state, actor and reason. Applies state changes and linked holds and events in one transaction. Keep allowed transition rules in the order module. |
| `payments.usp_ApplyProviderEvent` | Verified event ID, payment reference, event type, amount and currency. Records each event once and applies valid state transitions. Put late or mismatched events into reconciliation. Implement with online payments. |
| `catalog.usp_PublishPrices` | Optional when bulk pricing is needed. Accepts a batch with effective times, applies prices atomically and records who published them. |

Use EF Core for common CRUD, read queries and versioned migrations. Keep promotion arithmetic in one testable C# pricing service and reference server-computed rule versions in the order procedure. Stock, slot and coupon availability are rechecked under locks. Use the same documented lock order across transactions, acquire inventory locks in variant ID order and never call an external service inside the transaction. All alternative write paths must follow the same invariants. Use bounded retries for transient database failures on idempotent operations.

## First year

| Period | Work and release checks |
| --- | --- |
| Weeks 1–2 | Confirm pack pricing, serviceable postcodes, slots and cutoffs, cancellation and substitutions, coupon stacking and repeat-use rules with the business. Set up staging, migrations, seed catalogue and admin roles. |
| Weeks 3–8 | Build catalogue, prices, stock, campaign/coupon admin, customer cart, address and COD order flow. Move storefront reads and checkout off local storage in stages. Test pricing changes at checkout, expired coupons, competing checkouts for the last pack/slot/coupon, duplicate requests and mobile checkout. Pilot with a small delivery area and real fulfilment staff. |
| Months 3–4 | Add online payments if required, with sandbox tests for webhook replay, mismatches, late payments and refunds. Add order tracking, inventory reconciliation and the support workflow. |
| Months 5–12 | Track festival traffic and operational exceptions. Improve slow queries, catalogue caching and image delivery from measured results. Add more zones, database capacity or worker replicas as demand warrants. Review recurring incidents and restore results at months 6 and 12. |

Start with automated point-in-time backups and a monthly restore drill into staging. Propose a recovery point of 15 minutes and a recovery time of two hours, then verify those targets against the chosen database tier and owner response before launch. For self-managed SQL Server, use the full recovery model and schedule and monitor transaction-log backups if point-in-time recovery is required.

Run health checks and monitor checkout success and errors, API p95 latency, database CPU and slow queries, outbox age, inventory exceptions and payment reconciliation. Use an initial p95 target of 500 ms for catalogue API reads and 1 second for server-side checkout quotes under expected pilot traffic. Review exceptions weekly, patch monthly, and rehearse a rollback and a restore before major festivals. Keep database migrations backward compatible through the prior app release so rolling back application code remains possible.

## References

- [.NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core)
- [.NET SDK and Visual Studio version compatibility](https://learn.microsoft.com/en-us/dotnet/core/porting/versioning-sdk-msbuild-vs)
- [SQL Server recovery models](https://learn.microsoft.com/en-us/sql/relational-databases/backup-restore/recovery-models-sql-server)
