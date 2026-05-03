# StoreApiMock

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Mock server for **Apple App Store Connect API** and **Google Play Developer API**. Returns realistic fake data for revenue, sales, subscriptions, purchases, analytics, and financial reports — no real API keys needed.

**Why?** Testing against real App Store and Google Play APIs requires actual accounts, real credentials, and is rate-limited. This mock server lets you develop and test your integrations locally with deterministic, realistic responses.

## Features

- **Apple App Store Connect API** — Apps, versions, sales reports, finance reports, analytics, reviews, subscriptions, IAP, performance metrics
- **Google Play Developer API** — Subscriptions, IAP products, orders, purchases, voided purchases, reviews, tracks, vitals metrics, sales/earnings reports
- **Deterministic data** — Same request always returns the same response (seeded PRNG)
- **No API keys needed** — Accepts any well-formed JWT (Apple) or `ya29.*` token (Google)
- **Single binary, zero config** — Just `npm install && npm run dev`

## Quick Start

```bash
cd mock-server
npm install
npm run dev
# Server runs on http://localhost:3001
```

## Architecture

```
mock-server/
  src/
    index.ts          # Main server, route wiring, Apple endpoints
    auth.ts           # Apple JWT validation middleware
    reports.ts        # Apple sales/finance TSV report generators
    analytics.ts      # Apple analytics async flow + CSV generators
    data.ts           # Shared fake app catalog, PRNG utilities
    google-auth.ts    # Google OAuth2 token exchange + Bearer validation
    google-play.ts    # All Google Play API routes
    google-data.ts    # Google-specific fake data + CSV generators
```

Single Hono server serves both APIs on the same port. Each API uses its own auth middleware:
- Apple routes (`/v1/*`) use JWT (ES256) validation
- Google routes (`/androidpublisher/*`, `/v1beta1/*`, `/gcs/*`) use OAuth2 Bearer token validation

Data is **deterministic** — same request always returns the same data (seeded PRNG based on date/params).

---

## Apple App Store Connect API

**Real base URL:** `https://api.appstoreconnect.apple.com`
**Mock base URL:** `http://localhost:3001`

### Authentication

Apple uses JWT signed with ES256. The mock validates JWT **structure** (not signature):
- Header must have `alg: "ES256"`, `kid`, `typ: "JWT"`
- Payload must have `iss`, `aud: "appstoreconnect-v1"`, `exp` (not expired)

#### Generate a test token

```bash
HEADER=$(echo -n '{"alg":"ES256","kid":"TESTKEY123","typ":"JWT"}' | base64 | tr -d '=' | tr '+/' '-_')
PAYLOAD=$(echo -n "{\"iss\":\"your-issuer-id\",\"aud\":\"appstoreconnect-v1\",\"exp\":$(($(date +%s) + 1200)),\"iat\":$(date +%s)}" | base64 | tr -d '=' | tr '+/' '-_')
TOKEN="${HEADER}.${PAYLOAD}.fakesignature"
```

### Endpoints

#### GET /v1/salesReports

Returns gzip-compressed TSV. Decompress with `gunzip`.

**Required query params:**

| Parameter | Values |
|-----------|--------|
| `filter[vendorNumber]` | Any string (e.g. `85555555`) |
| `filter[reportType]` | `SALES`, `SUBSCRIPTION`, `SUBSCRIPTION_EVENT`, `SUBSCRIBER`, `NEWSSTAND`, `PRE_ORDER` |
| `filter[reportSubType]` | `SUMMARY`, `DETAILED`, `OPT_IN` |
| `filter[frequency]` | `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY` |
| `filter[reportDate]` | `YYYY-MM-DD` (daily) or `YYYY-MM` (monthly) |

**Example:**

```bash
curl -H "Authorization: Bearer $TOKEN" --globoff \
  "http://localhost:3001/v1/salesReports?filter[reportType]=SALES&filter[reportSubType]=SUMMARY&filter[frequency]=DAILY&filter[reportDate]=2026-03-15&filter[vendorNumber]=85555555" \
  --output sales.gz && gunzip -c sales.gz
```

**TSV columns (28, matches Apple docs):**

```
Provider, Provider Country, SKU, Developer, Title, Version,
Product Type Identifier, Units, Developer Proceeds (per unit), Begin Date,
End Date, Customer Currency, Country Code, Currency of Proceeds,
Apple Identifier, Customer Price, Promo Code, Parent Identifier,
Subscription, Period, Category, CMB, Supported Platforms, Device,
Preserved Pricing, Proceeds Reason, Client, Order Type
```

**Report types:**
- `SALES` — app sales per country (3 apps x 8 countries + IAP rows)
- `SUBSCRIPTION` — active subscribers + free trial counts per tier (4 subs x 5 countries)
- `SUBSCRIPTION_EVENT` — Subscribe/Cancel/Renew/Crossgrade/Downgrade counts
- `PRE_ORDER` — pre-order counts

#### GET /v1/financeReports

Returns gzip-compressed TSV.

**Required query params:**

| Parameter | Values |
|-----------|--------|
| `filter[vendorNumber]` | Any string |
| `filter[regionCode]` | Country code (`US`, `GB`, etc.) or `ZZ` for all |
| `filter[reportDate]` | `YYYY-MM` |
| `filter[reportType]` | `FINANCIAL`, `FINANCE_DETAIL` |

**Example:**

```bash
curl -H "Authorization: Bearer $TOKEN" --globoff \
  "http://localhost:3001/v1/financeReports?filter[vendorNumber]=85555555&filter[regionCode]=ZZ&filter[reportDate]=2026-03&filter[reportType]=FINANCIAL" \
  --output finance.gz && gunzip -c finance.gz
```

**TSV columns (22, matches Apple docs):**

```
Start Date, End Date, UPC, ISRC / ISBN, Vendor Identifier, Quantity,
Partner Share, Extended Partner Share, Partner Share Currency,
Sale or Return, Apple Identifier, Artist / Show / Developer / Author,
Title, Label / Studio / Network / Developer / Publisher, Grid,
Product Type Identifier, ISAN / Other Identifier, Country of Sale,
Pre-order Flag, Promo Code, Customer Price, Customer Currency
```

#### Analytics Reports (async flow)

Multi-step flow matching Apple's real API:

**Step 1 — Create request:**
```bash
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"data":{"type":"analyticsReportRequests","attributes":{"accessType":"ONGOING"},"relationships":{"app":{"data":{"type":"apps","id":"1234567890"}}}}}' \
  http://localhost:3001/v1/analyticsReportRequests
```

**Step 2 — Check status:**
```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:3001/v1/analyticsReportRequests/{id}
```

**Step 3 — List reports:**
```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:3001/v1/analyticsReportRequests/{id}/reports
```

Returns 4 report types:
- `APP_STORE_ENGAGEMENT` — App Downloads (Date, App Name, Apple ID, Source, Device, Downloads, First Time, Redownloads)
- `APP_STORE_COMMERCE` — App Store Commerce (Date, App Name, Apple ID, Product Type, Units, Proceeds, Currency)
- `APP_USAGE` — App Sessions (Date, App Name, Apple ID, Sessions, Active Devices, Active Last 30 Days)
- `APP_CRASHES` — App Crashes (Date, App Name, Apple ID, App Version, Device, Crashes, Unique Devices)

**Step 4 — Get instances, segments, download CSV:**
```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:3001/v1/analyticsReports/{reportId}/instances
curl -H "Authorization: Bearer $TOKEN" http://localhost:3001/v1/analyticsReportInstances/{instanceId}/segments
# Response contains a download URL - fetch it to get CSV (no auth needed)
curl http://localhost:3001/mock-downloads/{filename}.csv
```

Each CSV contains 30 days of data for 3 apps (90 rows).

### Apple Error Responses

All errors follow Apple's format:
```json
{
  "errors": [{
    "status": "401",
    "code": "NOT_AUTHORIZED",
    "title": "A JSON web token is required in the authorization header."
  }]
}
```

| Scenario | Status | Code |
|----------|--------|------|
| Missing/invalid JWT | 401 | NOT_AUTHORIZED |
| Missing query params | 400 | PARAMETER_ERROR |
| Invalid reportType | 400 | PARAMETER_ERROR |
| Report request not found | 404 | NOT_FOUND |
| Unknown route | 404 | NOT_FOUND |

---

## Google Play Developer API

Three APIs mocked:
1. **Android Publisher API v3** — orders, purchases, subscriptions, IAP catalog
2. **Play Developer Reporting API v1beta1** — app vitals/metrics
3. **GCS Bulk Reports** — monthly sales and earnings CSV files

**Real base URLs:**
- `https://androidpublisher.googleapis.com`
- `https://playdeveloperreporting.googleapis.com`
- `gs://pubsite_prod_rev_{ID}/`

**Mock base URL:** `http://localhost:3001`

### Authentication

Google uses OAuth2 with service account credentials. Two flows supported:

#### 1. Service account JWT bearer (real flow)

```bash
# Build a service account JWT
SA_HEADER=$(echo -n '{"alg":"RS256","typ":"JWT"}' | base64 | tr -d '=' | tr '+/' '-_')
SA_PAYLOAD=$(echo -n '{"iss":"svc@project.iam.gserviceaccount.com","scope":"https://www.googleapis.com/auth/androidpublisher","aud":"https://oauth2.googleapis.com/token","exp":'$(($(date +%s)+3600))',"iat":'$(date +%s)'}' | base64 | tr -d '=' | tr '+/' '-_')
SA_JWT="${SA_HEADER}.${SA_PAYLOAD}.fakesig"

# Exchange for access token
curl -X POST http://localhost:3001/oauth2/token \
  -d "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${SA_JWT}"
```

#### 2. Simple client_credentials (for quick testing)

```bash
curl -X POST http://localhost:3001/oauth2/token -d "grant_type=client_credentials"
```

Both return:
```json
{
  "access_token": "ya29.mock-access-token-1-...",
  "token_type": "Bearer",
  "expires_in": 3600
}
```

**Shortcut:** Any token starting with `ya29.` is accepted without needing token exchange:
```bash
curl -H "Authorization: Bearer ya29.anything" ...
```

### Android Publisher API v3

#### GET /androidpublisher/v3/applications/{packageName}/monetization/subscriptions

List all subscriptions for an app.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/androidpublisher/v3/applications/com.example.weatherapp/monetization/subscriptions
```

Response includes `productId`, `basePlans` (with `billingPeriodDuration`, `state`, `regionalConfigs` with `priceMicros`), and `listings`.

#### GET /androidpublisher/v3/applications/{packageName}/monetization/subscriptions/{productId}

Get a single subscription. Returns 404 if not found.

#### GET /androidpublisher/v3/applications/{packageName}/inappproducts

List all in-app products for an app.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/androidpublisher/v3/applications/com.example.weatherapp/inappproducts
```

#### GET /androidpublisher/v3/applications/{packageName}/inappproducts/{sku}

Get a single in-app product. Returns 404 if not found.

#### GET /androidpublisher/v3/applications/{packageName}/orders/{orderId}

Get order details including charges, tax, payment method, and line items.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/androidpublisher/v3/applications/com.example.weatherapp/orders/GPA.1234-5678-9012-3456
```

Response:
```json
{
  "orderId": "GPA.1234-5678-9012-3456",
  "packageName": "com.example.weatherapp",
  "eventHistory": [{
    "eventType": "PURCHASE",
    "charges": [{
      "chargeType": "ORIGINAL",
      "amount": { "amountMicros": "4990000", "currencyCode": "USD" },
      "tax": { "amountMicros": "499000", "currencyCode": "USD" }
    }]
  }],
  "lineItems": [{
    "productId": "premium_unlock",
    "productType": "PRODUCT_TYPE_ONE_TIME"
  }]
}
```

#### GET /androidpublisher/v3/applications/{packageName}/purchases/subscriptionsv2/tokens/{token}

Verify a subscription purchase. Returns subscription state, expiry, renewal info.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/androidpublisher/v3/applications/com.example.weatherapp/purchases/subscriptionsv2/tokens/abc123
```

Response includes:
- `subscriptionState`: `SUBSCRIPTION_STATE_ACTIVE`, `_CANCELED`, `_EXPIRED`, `_PAUSED`, `_IN_GRACE_PERIOD`
- `lineItems` with `productId`, `expiryTime`, `autoRenewingPlan`
- `regionCode`, `startTime`, `latestOrderId`, `acknowledgementState`

Different tokens produce different states deterministically.

#### GET /androidpublisher/v3/applications/{packageName}/purchases/products/{productId}/tokens/{token}

Verify a one-time product purchase.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/androidpublisher/v3/applications/com.example.weatherapp/purchases/products/premium_unlock/tokens/xyz789
```

#### GET /androidpublisher/v3/applications/{packageName}/purchases/voidedpurchases

List voided (refunded) purchases.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3001/androidpublisher/v3/applications/com.example.weatherapp/purchases/voidedpurchases?maxResults=10"
```

Query params: `startTime`, `endTime`, `maxResults` (default 100).

### Play Developer Reporting API v1beta1

Query app vitals metrics. All metric sets use POST with the same request format.

**Supported metric sets:**
- `vitals.crashrate` — crashRate, crashRate7dUserWeighted, crashRate28dUserWeighted, distinctUsers
- `vitals.anrrate` — anrRate, anrRate7dUserWeighted, anrRate28dUserWeighted, distinctUsers
- `vitals.slowstartrate` — slowStartRate, distinctUsers
- `vitals.errors.counts` — errorReportCount, distinctUsers

```bash
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "timelineSpec": {
      "aggregationPeriod": "DAILY",
      "startTime": { "year": 2026, "month": 3, "day": 15 },
      "endTime": { "year": 2026, "month": 3, "day": 17 }
    },
    "dimensions": ["apiLevel"],
    "metrics": ["crashRate", "distinctUsers"]
  }' \
  http://localhost:3001/v1beta1/apps/com.example.weatherapp/vitals.crashrate:query
```

Response:
```json
{
  "rows": [{
    "startTime": { "year": 2026, "month": 3, "day": 15, "hours": 0 },
    "endTime": { "year": 2026, "month": 3, "day": 16, "hours": 0 },
    "dimensions": [{ "stringValue": "29" }],
    "metrics": [
      { "decimalValue": { "value": "0.9443" } },
      { "decimalValue": { "value": "3457" } }
    ]
  }]
}
```

### GCS Bulk Reports

Monthly sales and earnings reports as CSV. In production these live in Google Cloud Storage buckets — here they're served as direct HTTP downloads.

#### GET /gcs/pubsite_prod_rev/{developerId}/sales/

List available sales reports.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/gcs/pubsite_prod_rev/12345678/sales/
```

#### GET /gcs/pubsite_prod_rev/{developerId}/sales/salesreport_{YYYYMM}.csv

Download monthly sales report (~630 rows/month).

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/gcs/pubsite_prod_rev/12345678/sales/salesreport_202603.csv
```

**CSV columns (17, matches Google's format):**
```
Order Number, Order Charged Date, Order Charged Timestamp, Financial Status,
Device Model, Product Title, Product ID, Product Type, SKU ID,
Currency of Sale, Item Price, Taxes Collected, Charged Amount,
City of Buyer, State of Buyer, Postal Code of Buyer, Country of Buyer
```

- `Financial Status`: `Charged` or `Refund`
- `Product Type`: `subscription` or `inapp`

#### GET /gcs/pubsite_prod_rev/{developerId}/earnings/earnings_{YYYYMM}.csv

Download monthly earnings report (~310 rows/month).

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/gcs/pubsite_prod_rev/12345678/earnings/earnings_202603.csv
```

**CSV columns (17, matches Google's format):**
```
Description, Transaction Date, Transaction Time, Tax Type, Transaction Type,
Refund Type, Product Title, Product ID, Product Type, Buyer Country,
Buyer State, Buyer Postal Code, Buyer City, Amount (Buyer Currency),
Currency (Buyer Currency), Amount (Merchant Currency), Currency (Merchant Currency)
```

- `Transaction Type`: `Charge`, `Google fee`, `Tax`

### Google Error Responses

All errors follow Google's format:
```json
{
  "error": {
    "code": 401,
    "message": "Request had invalid authentication credentials.",
    "status": "UNAUTHENTICATED"
  }
}
```

| Scenario | Status | Status String |
|----------|--------|---------------|
| Missing/invalid Bearer token | 401 | UNAUTHENTICATED |
| Subscription not found | 404 | NOT_FOUND |
| IAP not found | 404 | NOT_FOUND |
| Bad OAuth2 grant type | 400 | — |

---

## Fake Data Catalog

### Apps (shared across both APIs)

| App | Apple ID | Package Name | Price |
|-----|----------|-------------|-------|
| WeatherNow Pro | 1234567890 | com.example.weatherapp | $4.99 |
| FitnessTrack+ | 1234567891 | com.example.fitnesstrack | $9.99 |
| QuickNotes | 1234567892 | com.example.notesapp | $2.99 |

### Apple Subscriptions

| SKU | Title | Price | Period |
|-----|-------|-------|--------|
| com.example.weatherapp.premium | WeatherNow Premium | $3.99 | 1 Month |
| com.example.weatherapp.annual | WeatherNow Annual | $29.99 | 1 Year |
| com.example.fitnesstrack.monthly | FitnessTrack Monthly | $7.99 | 1 Month |
| com.example.fitnesstrack.annual | FitnessTrack Annual | $59.99 | 1 Year |

### Google Subscriptions

| Product ID | Package | Plans |
|-----------|---------|-------|
| premium_monthly | com.example.weatherapp | monthly ($3.99), annual ($29.99) |
| pro_monthly | com.example.fitnesstrack | monthly ($7.99) |

### Google In-App Products

| SKU | Package | Price |
|-----|---------|-------|
| premium_unlock | com.example.weatherapp | $4.99 |
| coin_pack_100 | com.example.fitnesstrack | $0.99 |
| remove_ads | com.example.notesapp | $2.99 |

### Countries

Apple reports cover: US, GB, DE, JP, AU, CA, FR, BR

Google reports cover: US, GB, DE, JP, BR, IN, KR, AU

---

## Usage in Your App

Point your API client's base URL to the mock server:

```typescript
// Apple
const APPLE_BASE_URL = process.env.NODE_ENV === 'development'
  ? 'http://localhost:3001'
  : 'https://api.appstoreconnect.apple.com';

// Google
const GOOGLE_BASE_URL = process.env.NODE_ENV === 'development'
  ? 'http://localhost:3001'
  : 'https://androidpublisher.googleapis.com';

const GOOGLE_REPORTING_URL = process.env.NODE_ENV === 'development'
  ? 'http://localhost:3001'
  : 'https://playdeveloperreporting.googleapis.com';

const GOOGLE_OAUTH_URL = process.env.NODE_ENV === 'development'
  ? 'http://localhost:3001/oauth2/token'
  : 'https://oauth2.googleapis.com/token';
```

---

## Configuration

| Env Var | Default | Description |
|---------|---------|-------------|
| `PORT` | `3001` | Server port |

## Health Check

```bash
curl http://localhost:3001/health
# {"status":"ok","service":"store-api-mock","apis":["apple-app-store-connect","google-play-developer"]}
```

---

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes (`git commit -m 'Add my feature'`)
4. Push to the branch (`git push origin feature/my-feature`)
5. Open a Pull Request

Please ensure `npm run build` passes before submitting.

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
