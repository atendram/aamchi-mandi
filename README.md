# Aamchi Mandi — Fresh Everyday redesign

## Run the local store

With Node.js 24, run these commands from the project root in PowerShell. The first launch creates the SQLite database and the administrator account. Use a unique password with at least 12 characters.

```powershell
$env:MANDI_ADMIN_EMAIL = 'admin@aamchi.local'
$mandiPassword = Read-Host -Prompt 'Initial admin password (12+ characters)' -AsSecureString
$env:MANDI_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $mandiPassword).Password
npm.cmd start
```

Open [the storefront](http://127.0.0.1:3000/) and [the staff panel](http://127.0.0.1:3000/admin.html). The database is saved in `var/aamchi-mandi.sqlite`. In the staff panel, receive a lot with a use-by date on or after the delivery date before placing a COD test order. The sample PIN codes are 400001 and 400028.

The [local pilot guide](docs/local-pilot.md) covers permissions, operating procedures and rollout decisions. The rest of this README describes the original static prototype and its campaign preview.

An independent design demo. It has its own Site identity, repository and browser-state namespace. The previous sandstone gateway concept is not modified or republished.

## Direction and reference

The supplied Flutter APK was inspected as a compiled package, including its application strings and bundled assets. It was not run in an Android emulator. Embedded palette strings included `#163A28`, `#15803D`, `#22543D` and `#E6B325`. Category and feature strings included Vegetables, Leafy Greens, Seasonal Favourites, Family Baskets, Meal Combos & Kits and Rozana List. These informed this interpretation; it is not a screenshot-accurate recreation of the APK. The bundled logo was a Flutter placeholder, so the established Aamchi Mandi logo from the prior concept is retained.

The direction uses white space, forest green, warm yellow, simple produce categories and a restrained editorial illustration. The hero has left-aligned copy and a small harvest story: mangoes and a carrot move into the tokri. A product thumbnail follows a short arc into the header basket when added. Both respect reduced motion; the hero pauses offscreen and in hidden tabs and has a manual pause control. Mobile keeps the same idea in a compact stacked banner, with a persistent five-item navigation bar.

## Page map

| File | Experience |
| --- | --- |
| `dist/index.html` | Homepage, animated harvest, six categories, fresh picks, basket introduction |
| `dist/shop.html` | Category filtering, search, pack-price filters and sorting |
| `dist/product.html?id=tomato` | Product information, pack selection, storage advice and recommendations |
| `dist/cart.html` | Tokri, quantity changes, removal and order totals |
| `dist/checkout.html` | Saved/new address, illustrative slot and explicit demo order submission |
| `dist/account.html` | Editable local profile and account overview |
| `dist/orders.html` | Sample history and active/delivered filters |
| `dist/order.html?id=AM-DEMO-1028` | Order contents, totals, address and reorder |
| `dist/track.html?id=AM-DEMO-1028` | Five-stage sample order journey |
| `dist/addresses.html` | Save, edit and remove local sample addresses |
| `dist/wishlist.html` | Saved Rozana favourites |
| `dist/about.html` | Brand story |
| `dist/help.html` | FAQs and links to account/order assistance |
| `dist/review.html` | Desktop, tablet, 390px and 320px review frames with a page selector |
| `dist/campaign-preview.html` | Festival theme, banner copy and offer designer with a separate storefront draft |

## Implementation

This buildless HTML/CSS/JavaScript prototype needs only static hosting. Serve `dist/` over HTTP or use Sites preview. `data.js` is the sample catalogue and category data; `app.js` contains the shared presentation and browser-local interactions; `styles.css` provides responsive layouts. The HTML pages are real separate entry files sharing those assets. The source has no build dependency, third-party runtime JavaScript, payment SDK or API secret.

Local state keys begin with `am-fresh-`. A basket row stores a product ID, valid pack weight and quantity, capped at 20 packs per size. Totals use the selected weight and quantity. Sample delivery is ₹29 below ₹499 and free at or above ₹499. Checkout writes an order locally, clears the local basket and opens its confirmation. Reordering preserves the original pack sizes. The included history uses demonstrative data; it has no relationship to the user's actual orders.

## Scope for the next implementation phase

This is a design review, not a production store. There is no real sign-in, OTP, server-side profile, account isolation, catalogue administration, stock reservation, payment collection, fulfilment, courier integration or live location tracking. Prices, inventory, service area, fee rules and delivery slots all need business confirmation. Sample details entered into the prototype stay in this browser. Use sample personal details for review.

Production work should replace the local repository methods with authenticated APIs for the catalogue, addresses, wishlist, cart, orders and tracking. The server must own prices, delivery eligibility, totals, inventory and order/payment state. Keep any real payment interaction separate from this demo action until the business flow is agreed.

## Validation

Browser verified desktop and narrow mobile rendering across the homepage, catalogue, product detail, basket, profile, orders, tracking, addresses, favourites, story and help. All checked pages had document width equal to viewport width at a 320px review frame (305px content area after the browser's scrollbar); desktop checks also had no horizontal overflow or missing images. The checkout was additionally checked with an active basket at the narrow mobile width.

The complete journey passed: choose 1kg tomatoes at ₹40, add a 500g banana pack at ₹30, increase tomatoes to two packs, and verify ₹110 subtotal + ₹29 sample delivery = ₹139. Save a sample address, place a demo order, confirm the basket clears, and open the new tracking page. Profile edits and saved favourites persist across page navigation. Fruits filtering returned two products; searching tomato returned one. A native-form ID shadowing issue caught in checkout QA was corrected and the full order journey rechecked successfully. JavaScript syntax and static local asset/link checks pass.

## Illustration provenance

The transparent harvest illustration was generated with the built-in image tool for this project, then encoded losslessly as `dist/assets/harvest-illustration.webp`. The original generation stays outside the served site. The prompt requested a restrained hand-painted gouache/editorial cartoon mango tree beside a woven tokri, forest and leaf greens, golden mangoes, carrots, tomatoes and leafy greens; a transparent background; no people, text, logo, gateway or busy scene; and empty space for a falling mango animated by code. Product photography and the established logo are reused from the earlier concept's committed assets.


## Seasonal campaigns and customer support

The main homepage banner has a Christmas slide and an everyday shopfront slide, selected manually with visible controls. The Christmas slide uses a painted tokri, candle and garland. The festive garland spans the full banner on desktop and starts above the headline on mobile. Themes can add a small page-heading accent and footer garland, use the footer only, or leave inner pages plain. The background rangoli is independent of the garland. Matching layered mandalas, inspired by the reference’s scalloped petals and striped bands rendered as fine, tone-on-tone watermarks tinted from the active festival palette, fill the top-right and bottom-left corners. In rotation modes both turn slowly behind the content on desktop and mobile. Hover and keyboard focus gently brighten them. The glow-only and still modes keep their geometry in place. Motion pauses offscreen, in hidden tabs, with the visitor’s pause control, or under reduced-motion preferences. Current festival presets cover Christmas, Diwali, Holi, Ganesh Chaturthi, Gudi Padwa and New Year, plus an Other festival option with an editable name and neutral floral decorations, and a no-decoration option.

The campaign designer accepts a theme, headline, description and percentage, and can target all products or chosen products. The copy editor supports Fraunces, DM Sans, a brand palette, bold and italic. Copy is stored as formatted text runs. Choose festival-default artwork, select a stock image or upload a local JPG, PNG or WebP up to 8 MB with alternative text. The draft converts uploads to optimised WebP in the browser. Preview Home, Shop, Tokri and My account in desktop or mobile frames. The theme changes on selection, and **Update preview** applies copy and offer edits. The draft is stored per tab and shown only in the designer's frame. Demo carts and orders created through the designer have their own browser storage namespace. Publishing or scheduling storefront campaigns through that screen requires the production admin API.

The public sample campaign is scheduled in `dist/storefront-settings.js` from 10 through 27 December 2026 in Asia/Kolkata. It applies 20% off all packs and shows regular and discounted prices. Product detail, price filters, support order drafts, the tokri and checkout share the same pack-price calculation. Pack prices are rounded to paise before quantity and totals. The ₹499 sample free-delivery threshold uses merchandise after festival and coupon discounts. New receipts retain pack prices captured at sample checkout. Older demo orders keep their original regular catalogue prices. The offer and festive accents disappear on the next page load after the campaign ends. The automatic popup setting remains available per campaign. This demo opens offer details on request.

Set `whatsappNumber` in `dist/storefront-settings.js` to the confirmed business number in international digits. With the field unset, visitors can copy a draft. With a number configured, they can open WhatsApp with a prepared draft and decide whether to send it. Drafts cover new orders, order issues and general enquiries. They leave customer phone numbers and delivery addresses out.

The generated Christmas illustration is stored at `dist/assets/christmas-tokri.webp`. The creative brief was a transparent, painterly wicker tokri of real market produce, with cranberry ribbon, pine, tiny gold ornaments, and a softly glowing ivory candle, with no lettering or backdrop. The generated art was resized and encoded as WebP for the banner. The built-in Diwali artwork at `dist/assets/diwali-tokri.webp` follows the same painted cutout style with a fresh produce tokri, terracotta diyas and marigold flowers.

### Production rollout

1. Add a Campaigns screen to the ASP.NET Core admin portal. Save each campaign with a title, copy, terms, image and alt text if needed, CTA, placement, priority, theme preset, start and end, popup setting, status and revision. Author schedules in Asia/Kolkata and store UTC instants in SQL Server. Support draft preview, publish, scheduled expiry and pause. Reuse compact presets for Christmas (pine, muted red and gold), Diwali (diyas and warm amber) and New Year (subtle gold). Store the approved asset ID, alternative text, copy styles and formatting runs, banner-garland setting, inner-page placement and motion setting with the campaign revision. Store finished image variants in object storage. Have the server rank active banners by placement and priority and choose one page theme. Use the default brand theme when nothing applies. Allow a popup for a single high-priority campaign, frequency-capped per revision.
2. Serve active campaigns and public support configuration through cacheable storefront API responses. Set the cache to expire by the next campaign transition and invalidate it on publish or pause. For coupons or price changes, link campaigns to a promotion rule validated at checkout using cart contents, dates, eligibility and usage limits. Record redemptions on the server. Treat banner clicks, popup dismissals and support opens as separate events and leave draft text out of analytics.
3. Start support with the verified WhatsApp Business number, published reply hours and a shared inbox the team checks. Route `Place an order` to sales and delivery/quality issues to support. When the team needs tracking and assignment, integrate a WhatsApp Business Platform inbox and a `SupportTicket` record with topic, order reference, status, assignee and last response. Verify webhook signatures and handle repeated events idempotently. Let customers find order help from the tracking page and give agents access only to the order details required to resolve the issue.

## Coupon and backend plan

Apply sample code `MANDI10` in the tokri or checkout for 10% off a merchandise subtotal of ₹199 or more after festival offers, up to ₹100. See the [backend plan](docs/backend-plan.md) for the production coupon, database and checkout design.
