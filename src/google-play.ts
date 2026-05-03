import { Hono } from "hono";
import { validateGoogleAuth } from "./google-auth.js";
import { seededRandom, dateToSeed } from "./data.js";
import {
  GOOGLE_APPS,
  GOOGLE_SUBSCRIPTIONS,
  GOOGLE_IAP,
  SUB_STATES,
  COUNTRIES_GOOGLE,
  mockOrderId,
  mockPurchaseToken,
  generateGoogleSalesCSV,
  generateGoogleEarningsCSV,
  generateMockReviews,
  generateMockTracks,
} from "./google-data.js";

export const googlePlay = new Hono();

// Google OAuth2 Bearer token auth — scoped to Google API paths only
googlePlay.use("/androidpublisher/*", validateGoogleAuth);
googlePlay.use("/v1beta1/*", validateGoogleAuth);
googlePlay.use("/gcs/*", validateGoogleAuth);

// ═══════════════════════════════════════════════════════════
// Android Publisher API v3
// Base: /androidpublisher/v3/applications/:packageName
// ═══════════════════════════════════════════════════════════

// ── Monetization: List Subscriptions ──
// GET /androidpublisher/v3/applications/{packageName}/monetization/subscriptions
googlePlay.get("/androidpublisher/v3/applications/:packageName/monetization/subscriptions", (c) => {
  const packageName = c.req.param("packageName");
  const subs = GOOGLE_SUBSCRIPTIONS.filter((s) => s.packageName === packageName);

  return c.json({
    subscriptions: subs.map((sub) => ({
      productId: sub.productId,
      packageName: sub.packageName,
      basePlans: sub.basePlans.map((bp) => ({
        basePlanId: bp.basePlanId,
        state: bp.state,
        autoRenewingBasePlanType: bp.autoRenewing ? { billingPeriodDuration: bp.billingPeriod } : undefined,
        regionalConfigs: bp.prices.map((p) => {
          const micros = parseInt(p.priceMicros);
          return {
            regionCode: p.regionCode,
            newSubscriberAvailability: true,
            price: {
              currencyCode: p.currencyCode,
              units: String(Math.floor(micros / 1000000)),
              nanos: (micros % 1000000) * 1000,
            },
          };
        }),
      })),
      listings: [{ languageCode: "en-US", title: `${sub.productId} Subscription` }],
    })),
  });
});

// ── Monetization: Get Subscription ──
googlePlay.get("/androidpublisher/v3/applications/:packageName/monetization/subscriptions/:productId", (c) => {
  const packageName = c.req.param("packageName");
  const productId = c.req.param("productId");
  const sub = GOOGLE_SUBSCRIPTIONS.find((s) => s.packageName === packageName && s.productId === productId);

  if (!sub) {
    return c.json({ error: { code: 404, message: "Subscription not found.", status: "NOT_FOUND" } }, 404);
  }

  return c.json({
    productId: sub.productId,
    packageName: sub.packageName,
    basePlans: sub.basePlans.map((bp) => ({
      basePlanId: bp.basePlanId,
      state: bp.state,
      autoRenewingBasePlanType: { billingPeriodDuration: bp.billingPeriod },
      regionalConfigs: bp.prices.map((p) => {
        const micros = parseInt(p.priceMicros);
        return {
          regionCode: p.regionCode,
          newSubscriberAvailability: true,
          price: {
            currencyCode: p.currencyCode,
            units: String(Math.floor(micros / 1000000)),
            nanos: (micros % 1000000) * 1000,
          },
        };
      }),
    })),
    listings: [{ languageCode: "en-US", title: `${sub.productId} Subscription` }],
  });
});

// ── In-App Products: List ──
googlePlay.get("/androidpublisher/v3/applications/:packageName/inappproducts", (c) => {
  const packageName = c.req.param("packageName");
  const products = GOOGLE_IAP.filter((p) => p.packageName === packageName);

  return c.json({
    inappproduct: products.map((p) => ({
      packageName: p.packageName,
      sku: p.sku,
      status: "active",
      purchaseType: p.purchaseType,
      defaultPrice: { priceMicros: p.price, currency: p.currency },
      listings: { "en-US": { title: p.title, description: `${p.title} for ${packageName}` } },
    })),
  });
});

// ── In-App Products: Get ──
googlePlay.get("/androidpublisher/v3/applications/:packageName/inappproducts/:sku", (c) => {
  const packageName = c.req.param("packageName");
  const sku = c.req.param("sku");
  const product = GOOGLE_IAP.find((p) => p.packageName === packageName && p.sku === sku);

  if (!product) {
    return c.json({ error: { code: 404, message: "In-app product not found.", status: "NOT_FOUND" } }, 404);
  }

  return c.json({
    packageName: product.packageName,
    sku: product.sku,
    status: "active",
    purchaseType: product.purchaseType,
    defaultPrice: { priceMicros: product.price, currency: product.currency },
    listings: { "en-US": { title: product.title } },
  });
});

// ── Orders: Get ──
// Real API uses Money type: { currencyCode, units (int64 string), nanos (int) }
googlePlay.get("/androidpublisher/v3/applications/:packageName/orders/:orderId", (c) => {
  const packageName = c.req.param("packageName");
  const orderId = c.req.param("orderId");
  const rand = seededRandom(dateToSeed(orderId));

  const app = GOOGLE_APPS.find((a) => a.packageName === packageName) || GOOGLE_APPS[0];
  const isSub = rand() > 0.5;
  const priceUnits = isSub ? "3" : "4";
  const priceNanos = isSub ? 990000000 : 990000000;
  const taxNanos = isSub ? 399000000 : 499000000;
  const createTime = new Date(Date.now() - Math.floor(rand() * 30 * 86400000)).toISOString();

  return c.json({
    orderId,
    purchaseToken: mockPurchaseToken(dateToSeed(orderId)),
    state: "PROCESSED",
    createTime,
    lastEventTime: createTime,
    lineItems: [
      {
        productId: isSub ? "premium_monthly" : "premium_unlock",
        productTitle: isSub ? `${app.title} Premium` : "Premium Unlock",
        listingPrice: { currencyCode: "USD", units: priceUnits, nanos: priceNanos },
        tax: { currencyCode: "USD", units: "0", nanos: taxNanos },
        total: { currencyCode: "USD", units: priceUnits, nanos: priceNanos + taxNanos },
        ...(isSub
          ? { subscriptionDetails: { basePlanId: "monthly-plan" } }
          : { oneTimePurchaseDetails: {} }),
      },
    ],
    total: { currencyCode: "USD", units: priceUnits, nanos: priceNanos + taxNanos },
    tax: { currencyCode: "USD", units: "0", nanos: taxNanos },
    developerRevenueInBuyerCurrency: {
      currencyCode: "USD",
      units: String(Math.floor((parseInt(priceUnits) * 1e9 + priceNanos) * 0.7 / 1e9)),
      nanos: Math.floor(((parseInt(priceUnits) * 1e9 + priceNanos) * 0.7) % 1e9),
    },
    salesChannel: "PLAY_STORE",
    buyerAddress: {
      buyerCountry: COUNTRIES_GOOGLE[Math.floor(rand() * COUNTRIES_GOOGLE.length)],
      buyerState: "CA",
      buyerPostcode: String(10000 + Math.floor(rand() * 90000)),
    },
    orderHistory: {},
  });
});

// ── Orders: Batch Get ──
googlePlay.get("/androidpublisher/v3/applications/:packageName/orders\\:batchGet", (c) => {
  const packageName = c.req.param("packageName");
  const orderIds = c.req.queries("orderIds") || [];

  const orders = orderIds.map((orderId) => {
    const rand = seededRandom(dateToSeed(orderId));
    return {
      orderId,
      packageName,
      lineItems: [{
        productId: rand() > 0.5 ? "premium_monthly" : "premium_unlock",
        productType: rand() > 0.5 ? "PRODUCT_TYPE_SUBSCRIPTION" : "PRODUCT_TYPE_ONE_TIME",
      }],
    };
  });

  return c.json({ orders });
});

// ── Purchases: Subscription v2 ──
googlePlay.get("/androidpublisher/v3/applications/:packageName/purchases/subscriptionsv2/tokens/:token", (c) => {
  const packageName = c.req.param("packageName");
  const token = c.req.param("token");
  const rand = seededRandom(dateToSeed(token));

  const stateIdx = Math.floor(rand() * SUB_STATES.length);
  const startTime = new Date(Date.now() - Math.floor(rand() * 90 * 86400000));
  const expiryTime = new Date(startTime.getTime() + 30 * 86400000);

  return c.json({
    kind: "androidpublisher#subscriptionPurchaseV2",
    regionCode: COUNTRIES_GOOGLE[Math.floor(rand() * COUNTRIES_GOOGLE.length)],
    startTime: startTime.toISOString(),
    subscriptionState: SUB_STATES[stateIdx],
    latestOrderId: mockOrderId(dateToSeed(token)),
    lineItems: [
      {
        productId: "premium_monthly",
        expiryTime: expiryTime.toISOString(),
        autoRenewingPlan: {
          autoRenewEnabled: stateIdx < 2,
          priceChangeDetails: null,
        },
        offerDetails: {
          basePlanId: "monthly-plan",
        },
      },
    ],
    acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
  });
});

// ── Purchases: Product (one-time) ──
googlePlay.get("/androidpublisher/v3/applications/:packageName/purchases/products/:productId/tokens/:token", (c) => {
  const rand = seededRandom(dateToSeed(c.req.param("token")));

  return c.json({
    kind: "androidpublisher#productPurchase",
    purchaseTimeMillis: String(Date.now() - Math.floor(rand() * 30 * 86400000)),
    purchaseState: 0, // 0=purchased
    consumptionState: Math.floor(rand() * 2),
    developerPayload: "",
    orderId: mockOrderId(dateToSeed(c.req.param("token"))),
    purchaseType: 0,
    acknowledgementState: 1,
    purchaseToken: c.req.param("token"),
    productId: c.req.param("productId"),
    quantity: 1,
    regionCode: COUNTRIES_GOOGLE[Math.floor(rand() * COUNTRIES_GOOGLE.length)],
    refundableQuantity: 1,
  });
});

// ── Purchases: Voided Purchases ──
// Query params: startTime/endTime in millis since epoch, type (0=inapp, 1=both),
// pageSelection.maxResults (1-1000), pageSelection.startIndex, pageSelection.token
// Also accepts plain maxResults for backward compat
googlePlay.get("/androidpublisher/v3/applications/:packageName/purchases/voidedpurchases", (c) => {
  const packageName = c.req.param("packageName");
  const startTime = c.req.query("startTime"); // millis since epoch
  const endTime = c.req.query("endTime");     // millis since epoch
  const maxResults = Math.min(parseInt(c.req.query("pageSelection.maxResults") || c.req.query("maxResults") || "1000"), 1000);
  const type = parseInt(c.req.query("type") || "0"); // 0=inapp only, 1=inapp+subs

  const seed = dateToSeed(packageName + (startTime || "void"));
  const rand = seededRandom(seed);
  const count = Math.min(Math.floor(rand() * 20) + 1, maxResults);

  const voidedPurchases = Array.from({ length: count }, (_, i) => {
    const voidTime = new Date(Date.now() - Math.floor(rand() * 30 * 86400000));
    const isSub = type === 1 && rand() > 0.5;
    return {
      purchaseToken: mockPurchaseToken(seed + i),
      purchaseTimeMillis: String(voidTime.getTime() - Math.floor(rand() * 7 * 86400000)),
      voidedTimeMillis: String(voidTime.getTime()),
      orderId: mockOrderId(seed + i),
      voidedSource: Math.floor(rand() * 3), // 0=user, 1=developer, 2=google
      voidedReason: Math.floor(rand() * 9), // 0=other, 1=remorse, 2=not_received, 3=defective, 4=accidental, 5=fraud, 6=friendly_fraud, 7=chargeback, 8=unacknowledged
      voidedQuantity: 1,
      kind: "androidpublisher#voidedPurchase",
    };
  });

  return c.json({
    voidedPurchases,
    pageInfo: { totalResults: count, resultPerPage: maxResults, startIndex: 0 },
    tokenPagination: {},
  });
});

// ── Reviews: List ──
// GET /androidpublisher/v3/applications/{packageName}/reviews
googlePlay.get("/androidpublisher/v3/applications/:packageName/reviews", (c) => {
  const packageName = c.req.param("packageName");
  const maxResults = parseInt(c.req.query("maxResults") || "20");
  const startIndex = parseInt(c.req.query("startIndex") || "0");
  const token = c.req.query("token");

  const allReviews = generateMockReviews(packageName, 50);
  const offset = token ? parseInt(token) : startIndex;
  const reviews = allReviews.slice(offset, offset + maxResults);
  const hasMore = offset + maxResults < allReviews.length;

  return c.json({
    reviews,
    tokenPagination: {
      ...(hasMore ? { nextPageToken: String(offset + maxResults) } : {}),
      ...(offset > 0 ? { previousPageToken: String(Math.max(0, offset - maxResults)) } : {}),
    },
    pageInfo: {
      totalResults: allReviews.length,
      resultPerPage: maxResults,
      startIndex: offset,
    },
  });
});

// ── Reviews: Get Single ──
googlePlay.get("/androidpublisher/v3/applications/:packageName/reviews/:reviewId", (c) => {
  const packageName = c.req.param("packageName");
  const reviewId = c.req.param("reviewId");
  const allReviews = generateMockReviews(packageName, 50);
  const review = allReviews.find((r: any) => r.reviewId === reviewId);

  if (!review) {
    return c.json({ error: { code: 404, message: "Review not found.", status: "NOT_FOUND" } }, 404);
  }
  return c.json(review);
});

// ── Reviews: Reply ──
// POST /androidpublisher/v3/applications/{packageName}/reviews/{reviewId}:reply
googlePlay.post("/androidpublisher/v3/applications/:packageName/reviews/:reviewId\\:reply", async (c) => {
  const body = await c.req.json();
  const replyText = body.replyText || "";

  return c.json({
    result: {
      replyText,
      lastEdited: {
        seconds: String(Math.floor(Date.now() / 1000)),
        nanos: 0,
      },
    },
  });
});

// ── Edits: Create ──
// POST /androidpublisher/v3/applications/{packageName}/edits
googlePlay.post("/androidpublisher/v3/applications/:packageName/edits", (c) => {
  const packageName = c.req.param("packageName");
  return c.json({
    id: `edit-${Date.now()}`,
    expiryTimeSeconds: String(Math.floor(Date.now() / 1000) + 3600),
  });
});

// ── Edits: List Tracks ──
// GET /androidpublisher/v3/applications/{packageName}/edits/{editId}/tracks
googlePlay.get("/androidpublisher/v3/applications/:packageName/edits/:editId/tracks", (c) => {
  const packageName = c.req.param("packageName");
  const tracks = generateMockTracks(packageName);
  return c.json({ kind: "androidpublisher#tracksListResponse", tracks });
});

// ── Edits: Get Track ──
googlePlay.get("/androidpublisher/v3/applications/:packageName/edits/:editId/tracks/:track", (c) => {
  const packageName = c.req.param("packageName");
  const trackName = c.req.param("track");
  const tracks = generateMockTracks(packageName);
  const track = tracks.find((t: any) => t.track === trackName);

  if (!track) {
    return c.json({ error: { code: 404, message: "Track not found.", status: "NOT_FOUND" } }, 404);
  }
  return c.json(track);
});

// ═══════════════════════════════════════════════════════════
// Play Developer Reporting API v1beta1
// Real base: https://playdeveloperreporting.googleapis.com
// Real path: /v1beta1/apps/{pkg}/{metricSet}:query (CamelCase names)
// Mock also accepts old vitals.* paths for backward compat
// ═══════════════════════════════════════════════════════════

// ── Vitals: Metric Set Query ──
// Matches both CamelCase (crashRateMetricSet:query) and old (vitals.crashrate:query)
googlePlay.post("/v1beta1/apps/:packageName/*", async (c) => {
  const packageName = c.req.param("packageName");
  const rest = c.req.path.split(`/apps/${packageName}/`)[1] || "";
  const metricSet = rest.replace(":query", "").toLowerCase();
  const body = await c.req.json();

  const timeline = body.timelineSpec || {};
  const startTime = timeline.startTime || { year: 2026, month: 3, day: 1 };
  const endTime = timeline.endTime || { year: 2026, month: 3, day: 19 };
  const dimensions = body.dimensions || [];

  const seed = dateToSeed(`${packageName}-${metricSet}-${startTime.year}${startTime.month}${startTime.day}`);
  const rand = seededRandom(seed);

  const rows: any[] = [];
  const startDate = new Date(startTime.year, startTime.month - 1, startTime.day);
  const endDate = new Date(endTime.year, endTime.month - 1, endTime.day);

  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    const row: any = {
      aggregationPeriod: "DAILY",
      startTime: {
        year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(),
        timeZone: { id: "America/Los_Angeles" },
      },
      endTime: {
        year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() + 1,
        timeZone: { id: "America/Los_Angeles" },
      },
      dimensions: [],
      metrics: [],
    };

    // Real API returns { dimension, stringValue/int64Value } per dimension
    for (const dim of dimensions) {
      if (dim === "apiLevel") row.dimensions.push({ dimension: "apiLevel", int64Value: String(Math.floor(rand() * 5) + 29) });
      else if (dim === "deviceModel") row.dimensions.push({ dimension: "deviceModel", stringValue: "samsung/SM-S911B" });
      else if (dim === "countryCode") row.dimensions.push({ dimension: "countryCode", stringValue: "US" });
      else if (dim === "versionCode") row.dimensions.push({ dimension: "versionCode", int64Value: String(Math.floor(rand() * 10) + 100) });
      else row.dimensions.push({ dimension: dim, stringValue: "unknown" });
    }

    // Real API returns { metric, decimalValue: { value } } per metric
    if (metricSet.includes("crashrate")) {
      row.metrics = [
        { metric: "crashRate", decimalValue: { value: (rand() * 2).toFixed(4) } },
        { metric: "crashRate7dUserWeighted", decimalValue: { value: (rand() * 1.5).toFixed(4) } },
        { metric: "crashRate28dUserWeighted", decimalValue: { value: (rand() * 1.2).toFixed(4) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 10000) + 100) } },
      ];
    } else if (metricSet.includes("anrrate")) {
      row.metrics = [
        { metric: "anrRate", decimalValue: { value: (rand() * 0.5).toFixed(4) } },
        { metric: "anrRate7dUserWeighted", decimalValue: { value: (rand() * 0.4).toFixed(4) } },
        { metric: "anrRate28dUserWeighted", decimalValue: { value: (rand() * 0.3).toFixed(4) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 10000) + 100) } },
      ];
    } else if (metricSet.includes("slowstartrate")) {
      row.metrics = [
        { metric: "slowStartRate", decimalValue: { value: (rand() * 5).toFixed(4) } },
        { metric: "slowStartRate7dUserWeighted", decimalValue: { value: (rand() * 4).toFixed(4) } },
        { metric: "slowStartRate28dUserWeighted", decimalValue: { value: (rand() * 3.5).toFixed(4) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 10000) + 100) } },
      ];
    } else if (metricSet.includes("errorcount")) {
      row.metrics = [
        { metric: "errorReportCount", decimalValue: { value: String(Math.floor(rand() * 500)) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 5000) + 50) } },
      ];
    } else if (metricSet.includes("excessivewakeuprate")) {
      row.metrics = [
        { metric: "excessiveWakeupRate", decimalValue: { value: (rand() * 1.0).toFixed(4) } },
        { metric: "excessiveWakeupRate7dUserWeighted", decimalValue: { value: (rand() * 0.8).toFixed(4) } },
        { metric: "excessiveWakeupRate28dUserWeighted", decimalValue: { value: (rand() * 0.6).toFixed(4) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 10000) + 100) } },
      ];
    } else if (metricSet.includes("lmkrate")) {
      row.metrics = [
        { metric: "lmkRate", decimalValue: { value: (rand() * 3).toFixed(4) } },
        { metric: "lmkRate7dUserWeighted", decimalValue: { value: (rand() * 2.5).toFixed(4) } },
        { metric: "lmkRate28dUserWeighted", decimalValue: { value: (rand() * 2).toFixed(4) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 10000) + 100) } },
      ];
    } else if (metricSet.includes("slowrenderingrate")) {
      row.metrics = [
        { metric: "slowRenderingRate", decimalValue: { value: (rand() * 8).toFixed(4) } },
        { metric: "slowRenderingRate7dUserWeighted", decimalValue: { value: (rand() * 7).toFixed(4) } },
        { metric: "slowRenderingRate28dUserWeighted", decimalValue: { value: (rand() * 6).toFixed(4) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 10000) + 100) } },
      ];
    } else if (metricSet.includes("stuckbackgroundwakelockrate")) {
      row.metrics = [
        { metric: "stuckBackgroundWakelockRate", decimalValue: { value: (rand() * 0.5).toFixed(4) } },
        { metric: "stuckBackgroundWakelockRate7dUserWeighted", decimalValue: { value: (rand() * 0.4).toFixed(4) } },
        { metric: "stuckBackgroundWakelockRate28dUserWeighted", decimalValue: { value: (rand() * 0.3).toFixed(4) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 10000) + 100) } },
      ];
    } else {
      // Generic fallback (also catches old "vitals.errors" path)
      row.metrics = [
        { metric: "errorReportCount", decimalValue: { value: String(Math.floor(rand() * 500)) } },
        { metric: "distinctUsers", decimalValue: { value: String(Math.floor(rand() * 5000) + 50) } },
      ];
    }

    rows.push(row);
  }

  return c.json({
    rows,
    nextPageToken: rows.length >= (body.pageSize || 1000) ? "mock-next-page-token" : undefined,
  });
});

// ═══════════════════════════════════════════════════════════
// GCS Bulk Reports (mocked as direct HTTP downloads)
// Real: gs://pubsite_prod_rev_{ID}/sales/salesreport_YYYYMM.zip
// Mock: /gcs/pubsite_prod_rev/:developerId/sales/salesreport_:yearMonth.csv
// ═══════════════════════════════════════════════════════════

// List available reports
googlePlay.get("/gcs/pubsite_prod_rev/:developerId/:reportType/", (c) => {
  const reportType = c.req.param("reportType");
  const developerId = c.req.param("developerId");
  const months = ["2026-01", "2026-02", "2026-03"];

  const files = months.map((m) => {
    const prefix = reportType === "sales" ? "salesreport" : "earnings";
    return `gs://pubsite_prod_rev_${developerId}/${reportType}/${prefix}_${m.replace("-", "")}.csv`;
  });

  return c.json({ files });
});

// Download sales report CSV
// Matches: /gcs/pubsite_prod_rev/{id}/sales/salesreport_202603.csv
googlePlay.get("/gcs/pubsite_prod_rev/:developerId/sales/*", (c) => {
  const filename = c.req.path.split("/sales/")[1] || "";
  const match = filename.match(/salesreport_(\d{6})\.csv/);
  if (!match) {
    return c.json({ error: { code: 404, message: "Report not found.", status: "NOT_FOUND" } }, 404);
  }
  const yearMonth = match[1];
  const formatted = `${yearMonth.slice(0, 4)}-${yearMonth.slice(4)}`;
  const csv = generateGoogleSalesCSV(formatted);

  c.header("Content-Type", "text/csv");
  c.header("Content-Disposition", `attachment; filename="salesreport_${yearMonth}.csv"`);
  return c.text(csv);
});

// Download earnings report CSV
// Matches: /gcs/pubsite_prod_rev/{id}/earnings/earnings_202603.csv
googlePlay.get("/gcs/pubsite_prod_rev/:developerId/earnings/*", (c) => {
  const filename = c.req.path.split("/earnings/")[1] || "";
  const match = filename.match(/earnings_(\d{6})\.csv/);
  if (!match) {
    return c.json({ error: { code: 404, message: "Report not found.", status: "NOT_FOUND" } }, 404);
  }
  const yearMonth = match[1];
  const formatted = `${yearMonth.slice(0, 4)}-${yearMonth.slice(4)}`;
  const csv = generateGoogleEarningsCSV(formatted);

  c.header("Content-Type", "text/csv");
  c.header("Content-Disposition", `attachment; filename="earnings_${yearMonth}.csv"`);
  return c.text(csv);
});
