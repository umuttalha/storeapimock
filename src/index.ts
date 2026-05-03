import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { logger } from "hono/logger";
import { validateJwt } from "./auth.js";
import { generateSalesReport, generateFinanceReport } from "./reports.js";
import {
  createReportRequest,
  getReportRequest,
  formatReportRequestJsonApi,
  formatReportsListJsonApi,
  generateAnalyticsCSV,
} from "./analytics.js";
import { handleTokenExchange } from "./google-auth.js";
import { googlePlay } from "./google-play.js";
import { APPS, seededRandom, dateToSeed } from "./data.js";

const app = new Hono();

app.use("*", logger());

// Health check (no auth)
app.get("/health", (c) => c.json({ status: "ok", service: "storeapimock", apis: ["apple-app-store-connect", "google-play-developer"] }));

// ═══════════════════════════════════════════════════════════
// Google OAuth2 token endpoint (no auth required)
// ═══════════════════════════════════════════════════════════
app.post("/oauth2/token", handleTokenExchange);

// ═══════════════════════════════════════════════════════════
// Google Play Developer API routes
// ═══════════════════════════════════════════════════════════
app.route("/", googlePlay);

// All /v1/* routes require JWT
app.use("/v1/*", validateJwt);

// ── List Apps ──
// GET /v1/apps
app.get("/v1/apps", (c) => {
  const limit = Math.min(parseInt(c.req.query("limit") || "100"), 200);
  const filterBundleId = c.req.query("filter[bundleId]");
  const baseUrl = `http://localhost:${PORT}`;

  let apps = APPS.map((a) => ({
    type: "apps" as const,
    id: a.appleId,
    attributes: {
      name: a.title,
      bundleId: a.sku,
      sku: a.sku,
      primaryLocale: "en-US",
      isOrEverWasMadeForKids: false,
      subscriptionStatusUrl: null,
      subscriptionStatusUrlVersion: null,
      subscriptionStatusUrlForSandbox: null,
      subscriptionStatusUrlVersionForSandbox: null,
      contentRightsDeclaration: "DOES_NOT_USE_THIRD_PARTY_CONTENT",
      streamlinedPurchasingEnabled: false,
    },
    relationships: {
      appStoreVersions: {
        links: {
          self: `${baseUrl}/v1/apps/${a.appleId}/relationships/appStoreVersions`,
          related: `${baseUrl}/v1/apps/${a.appleId}/appStoreVersions`,
        },
      },
      appInfos: {
        links: {
          self: `${baseUrl}/v1/apps/${a.appleId}/relationships/appInfos`,
          related: `${baseUrl}/v1/apps/${a.appleId}/appInfos`,
        },
      },
      builds: {
        links: {
          self: `${baseUrl}/v1/apps/${a.appleId}/relationships/builds`,
          related: `${baseUrl}/v1/apps/${a.appleId}/builds`,
        },
      },
    },
    links: {
      self: `${baseUrl}/v1/apps/${a.appleId}`,
    },
  }));

  if (filterBundleId) {
    apps = apps.filter((a) => a.attributes.bundleId === filterBundleId);
  }

  const result = apps.slice(0, limit);

  return c.json({
    data: result,
    links: {
      self: `${baseUrl}/v1/apps?limit=${limit}`,
    },
    meta: {
      paging: {
        total: result.length,
        limit,
      },
    },
  });
});

// GET /v1/apps/:id
app.get("/v1/apps/:id", (c) => {
  const id = c.req.param("id");
  const baseUrl = `http://localhost:${PORT}`;
  const a = APPS.find((app) => app.appleId === id);

  if (!a) {
    return c.json(
      { errors: [{ status: "404", code: "NOT_FOUND", title: "App not found." }] },
      404
    );
  }

  return c.json({
    data: {
      type: "apps",
      id: a.appleId,
      attributes: {
        name: a.title,
        bundleId: a.sku,
        sku: a.sku,
        primaryLocale: "en-US",
        isOrEverWasMadeForKids: false,
        subscriptionStatusUrl: null,
        subscriptionStatusUrlVersion: null,
        subscriptionStatusUrlForSandbox: null,
        subscriptionStatusUrlVersionForSandbox: null,
        contentRightsDeclaration: "DOES_NOT_USE_THIRD_PARTY_CONTENT",
        streamlinedPurchasingEnabled: false,
      },
      relationships: {
        appStoreVersions: {
          links: {
            self: `${baseUrl}/v1/apps/${a.appleId}/relationships/appStoreVersions`,
            related: `${baseUrl}/v1/apps/${a.appleId}/appStoreVersions`,
          },
        },
      },
      links: {
        self: `${baseUrl}/v1/apps/${a.appleId}`,
      },
    },
  });
});

// ── App Store Versions ──
// GET /v1/apps/:id/appStoreVersions
app.get("/v1/apps/:id/appStoreVersions", (c) => {
  const appId = c.req.param("id");
  const limit = Math.min(parseInt(c.req.query("limit") || "50"), 200);
  const filterPlatform = c.req.query("filter[platform]");
  const filterVersionString = c.req.query("filter[versionString]");
  const filterAppStoreState = c.req.query("filter[appStoreState]");
  const baseUrl = `http://localhost:${PORT}`;

  const a = APPS.find((app) => app.appleId === appId);
  if (!a) {
    return c.json(
      { errors: [{ status: "404", code: "NOT_FOUND", title: "App not found." }] },
      404
    );
  }

  // Generate realistic version history for each app
  const versionDefs = [
    { version: "1.0", state: "REPLACED_WITH_NEW_VERSION", date: "2024-06-15T10:00:00-07:00" },
    { version: "1.1", state: "REPLACED_WITH_NEW_VERSION", date: "2024-09-20T14:30:00-07:00" },
    { version: "1.2", state: "REPLACED_WITH_NEW_VERSION", date: "2025-01-10T09:00:00-07:00" },
    { version: "2.0", state: "READY_FOR_SALE", date: "2025-06-01T11:00:00-07:00" },
    { version: "2.1", state: "PREPARE_FOR_SUBMISSION", date: "2026-03-01T08:00:00-07:00" },
  ];

  let versions = versionDefs.map((v, i) => ({
    type: "appStoreVersions" as const,
    id: `${appId}-v${i + 1}`,
    attributes: {
      platform: "IOS" as const,
      versionString: v.version,
      appStoreState: v.state,
      appVersionState: v.state === "READY_FOR_SALE" ? "READY_FOR_DISTRIBUTION" : v.state,
      copyright: `2024-2026 ${a.developer}`,
      releaseType: v.state === "PREPARE_FOR_SUBMISSION" ? "MANUAL" : "AFTER_APPROVAL",
      reviewType: "APP_STORE",
      earliestReleaseDate: null,
      downloadable: v.state === "READY_FOR_SALE",
      createdDate: v.date,
    },
    relationships: {
      app: {
        data: { type: "apps" as const, id: appId },
      },
      appStoreVersionLocalizations: {
        links: {
          self: `${baseUrl}/v1/appStoreVersions/${appId}-v${i + 1}/relationships/appStoreVersionLocalizations`,
          related: `${baseUrl}/v1/appStoreVersions/${appId}-v${i + 1}/appStoreVersionLocalizations`,
        },
      },
      build: {
        links: {
          self: `${baseUrl}/v1/appStoreVersions/${appId}-v${i + 1}/relationships/build`,
          related: `${baseUrl}/v1/appStoreVersions/${appId}-v${i + 1}/build`,
        },
      },
    },
    links: {
      self: `${baseUrl}/v1/appStoreVersions/${appId}-v${i + 1}`,
    },
  }));

  if (filterPlatform) {
    versions = versions.filter((v) => v.attributes.platform === filterPlatform);
  }
  if (filterVersionString) {
    versions = versions.filter((v) => v.attributes.versionString === filterVersionString);
  }
  if (filterAppStoreState) {
    versions = versions.filter((v) => v.attributes.appStoreState === filterAppStoreState);
  }

  const result = versions.slice(0, limit);

  return c.json({
    data: result,
    links: {
      self: `${baseUrl}/v1/apps/${appId}/appStoreVersions?limit=${limit}`,
    },
    meta: {
      paging: {
        total: result.length,
        limit,
      },
    },
  });
});

// ── App Store Versions (flat path with filter) ──
// GET /v1/appStoreVersions?filter[app]=:appId
// Used by some MCP clients that call the flat endpoint instead of /v1/apps/:id/appStoreVersions
app.get("/v1/appStoreVersions", (c) => {
  const appId = c.req.query("filter[app]");
  const limit = Math.min(parseInt(c.req.query("limit") || "50"), 200);
  const filterPlatform = c.req.query("filter[platform]");
  const filterVersionString = c.req.query("filter[versionString]");
  const filterAppStoreState = c.req.query("filter[appStoreState]");
  const baseUrl = `http://localhost:${PORT}`;

  if (!appId) {
    return c.json(
      { errors: [{ status: "400", code: "PARAMETER_ERROR", title: "filter[app] is required." }] },
      400
    );
  }

  const a = APPS.find((app) => app.appleId === appId);
  if (!a) {
    return c.json(
      { errors: [{ status: "404", code: "NOT_FOUND", title: "App not found." }] },
      404
    );
  }

  const versionDefs = [
    { version: "1.0", state: "REPLACED_WITH_NEW_VERSION", date: "2024-06-15T10:00:00-07:00" },
    { version: "1.1", state: "REPLACED_WITH_NEW_VERSION", date: "2024-09-20T14:30:00-07:00" },
    { version: "1.2", state: "REPLACED_WITH_NEW_VERSION", date: "2025-01-10T09:00:00-07:00" },
    { version: "2.0", state: "READY_FOR_SALE", date: "2025-06-01T11:00:00-07:00" },
    { version: "2.1", state: "PREPARE_FOR_SUBMISSION", date: "2026-03-01T08:00:00-07:00" },
  ];

  let versions = versionDefs.map((v, i) => ({
    type: "appStoreVersions" as const,
    id: `${appId}-v${i + 1}`,
    attributes: {
      platform: "IOS" as const,
      versionString: v.version,
      appStoreState: v.state,
      appVersionState: v.state === "READY_FOR_SALE" ? "READY_FOR_DISTRIBUTION" : v.state,
      copyright: `2024-2026 ${a.developer}`,
      releaseType: v.state === "PREPARE_FOR_SUBMISSION" ? "MANUAL" : "AFTER_APPROVAL",
      reviewType: "APP_STORE",
      earliestReleaseDate: null,
      downloadable: v.state === "READY_FOR_SALE",
      createdDate: v.date,
    },
    relationships: {
      app: { data: { type: "apps" as const, id: appId } },
    },
    links: {
      self: `${baseUrl}/v1/appStoreVersions/${appId}-v${i + 1}`,
    },
  }));

  if (filterPlatform) versions = versions.filter((v) => v.attributes.platform === filterPlatform);
  if (filterVersionString) versions = versions.filter((v) => v.attributes.versionString === filterVersionString);
  if (filterAppStoreState) versions = versions.filter((v) => v.attributes.appStoreState === filterAppStoreState);

  const result = versions.slice(0, limit);

  return c.json({
    data: result,
    links: { self: `${baseUrl}/v1/appStoreVersions?filter[app]=${appId}&limit=${limit}` },
    meta: { paging: { total: result.length, limit } },
  });
});

// ── Sales Reports ──
// GET /v1/salesReports
app.get("/v1/salesReports", (c) => {
  const vendorNumber = c.req.query("filter[vendorNumber]");
  const reportType = c.req.query("filter[reportType]");
  const reportSubType = c.req.query("filter[reportSubType]");
  const frequency = c.req.query("filter[frequency]");
  const reportDate = c.req.query("filter[reportDate]");

  if (!vendorNumber || !reportType || !reportSubType || !frequency || !reportDate) {
    return c.json(
      {
        errors: [{
          status: "400",
          code: "PARAMETER_ERROR",
          title: "Missing required filter parameters.",
          detail: "Required: filter[vendorNumber], filter[reportType], filter[reportSubType], filter[frequency], filter[reportDate]",
        }],
      },
      400
    );
  }

  const validTypes = ["SALES", "SUBSCRIPTION", "SUBSCRIPTION_EVENT", "SUBSCRIBER", "NEWSSTAND", "PRE_ORDER"];
  if (!validTypes.includes(reportType)) {
    return c.json(
      { errors: [{ status: "400", code: "PARAMETER_ERROR", title: `Invalid reportType. Must be one of: ${validTypes.join(", ")}` }] },
      400
    );
  }

  const gzipData = generateSalesReport({ vendorNumber, reportType, reportSubType, frequency, reportDate });

  c.header("Content-Type", "application/a-gzip");
  c.header("Content-Disposition", `attachment; filename="S_${reportType}_${reportDate}.txt.gz"`);
  c.status(200);
  return c.body(gzipData as any);
});

// ── Finance Reports ──
// GET /v1/financeReports
app.get("/v1/financeReports", (c) => {
  const vendorNumber = c.req.query("filter[vendorNumber]");
  const regionCode = c.req.query("filter[regionCode]");
  const reportDate = c.req.query("filter[reportDate]");
  const reportType = c.req.query("filter[reportType]");

  if (!vendorNumber || !regionCode || !reportDate || !reportType) {
    return c.json(
      {
        errors: [{
          status: "400",
          code: "PARAMETER_ERROR",
          title: "Missing required filter parameters.",
          detail: "Required: filter[vendorNumber], filter[regionCode], filter[reportDate], filter[reportType]",
        }],
      },
      400
    );
  }

  const gzipData = generateFinanceReport({ vendorNumber, regionCode, reportDate, reportType });

  c.header("Content-Type", "application/a-gzip");
  c.header("Content-Disposition", `attachment; filename="F_${reportType}_${regionCode}_${reportDate}.txt.gz"`);
  c.status(200);
  return c.body(gzipData as any);
});

// ── Analytics Reports (async flow) ──

// POST /v1/analyticsReportRequests — create a report request
app.post("/v1/analyticsReportRequests", async (c) => {
  const body = await c.req.json();

  const appId = body?.data?.relationships?.app?.data?.id;
  const accessType = body?.data?.attributes?.accessType || "ONGOING";

  if (!appId) {
    return c.json(
      { errors: [{ status: "400", code: "PARAMETER_ERROR", title: "Missing app relationship in request body." }] },
      400
    );
  }

  const request = createReportRequest(appId, accessType);
  return c.json(formatReportRequestJsonApi(request), 201);
});

// GET /v1/analyticsReportRequests/:id — check status
app.get("/v1/analyticsReportRequests/:id", (c) => {
  const id = c.req.param("id");
  const request = getReportRequest(id);

  if (!request) {
    return c.json(
      { errors: [{ status: "404", code: "NOT_FOUND", title: "Report request not found." }] },
      404
    );
  }

  return c.json(formatReportRequestJsonApi(request));
});

// GET /v1/analyticsReportRequests/:id/reports — list reports
app.get("/v1/analyticsReportRequests/:id/reports", (c) => {
  const id = c.req.param("id");
  const request = getReportRequest(id);

  if (!request) {
    return c.json(
      { errors: [{ status: "404", code: "NOT_FOUND", title: "Report request not found." }] },
      404
    );
  }

  return c.json(formatReportsListJsonApi(request));
});

// GET /v1/analyticsReports/:reportId/instances — get download URLs
app.get("/v1/analyticsReports/:reportId/instances", (c) => {
  const reportId = c.req.param("reportId");

  return c.json({
    data: [
      {
        type: "analyticsReportInstances",
        id: `${reportId}-instance-1`,
        attributes: {
          granularity: "DAILY",
          processingDate: new Date().toISOString().slice(0, 10),
        },
        relationships: {
          segments: {
            links: {
              self: `/v1/analyticsReportInstances/${reportId}-instance-1/relationships/segments`,
              related: `/v1/analyticsReportInstances/${reportId}-instance-1/segments`,
            },
          },
        },
        links: {
          self: `/v1/analyticsReportInstances/${reportId}-instance-1`,
        },
      },
    ],
  });
});

// GET /v1/analyticsReportInstances/:instanceId/segments — get CSV download URL
app.get("/v1/analyticsReportInstances/:instanceId/segments", (c) => {
  const instanceId = c.req.param("instanceId");

  return c.json({
    data: [
      {
        type: "analyticsReportSegments",
        id: `${instanceId}-seg-1`,
        attributes: {
          checksum: "mock-checksum-abc123",
          sizeInBytes: 4096,
          url: `http://localhost:${PORT}/mock-downloads/${instanceId}.tsv`,
        },
        links: {
          self: `/v1/analyticsReportSegments/${instanceId}-seg-1`,
        },
      },
    ],
  });
});

// Mock TSV download endpoint (no auth, simulates Apple's CDN)
app.get("/mock-downloads/:filename", (c) => {
  const filename = c.req.param("filename");
  // Extract the report ID from filename (handle both .tsv and .csv extensions)
  const reportId = filename.replace("-instance-1.tsv", "").replace(".tsv", "").replace("-instance-1.csv", "").replace(".csv", "");
  const tsv = generateAnalyticsCSV(reportId);

  c.header("Content-Type", "text/tab-separated-values");
  c.header("Content-Disposition", `attachment; filename="${filename}"`);
  return c.text(tsv);
});

// ── Customer Reviews ──
// GET /v1/apps/:id/customerReviews
app.get("/v1/apps/:id/customerReviews", (c) => {
  const appId = c.req.param("id");
  const limit = Math.min(parseInt(c.req.query("limit") || "25"), 200);
  const sort = c.req.query("sort") || "-createdDate";
  const includeResponse = (c.req.query("include") || "").includes("response");
  const baseUrl = `http://localhost:${PORT}`;

  const a = APPS.find((app) => app.appleId === appId);
  if (!a) {
    return c.json({ errors: [{ status: "404", code: "NOT_FOUND", title: "App not found." }] }, 404);
  }

  const rng = seededRandom(dateToSeed(appId + "reviews"));
  const territories = ["USA", "GBR", "DEU", "JPN", "AUS", "FRA", "CAN", "BRA"];
  const reviewTexts = [
    { rating: 5, title: "Love it!", body: "This app is exactly what I needed. Works perfectly." },
    { rating: 4, title: "Pretty good", body: "Great app overall, just a few minor bugs." },
    { rating: 3, title: "Decent", body: "It does the job but could use some improvements." },
    { rating: 2, title: "Needs work", body: "Crashes too often. Please fix the stability issues." },
    { rating: 1, title: "Terrible", body: "Doesn't work at all on my device. Waste of money." },
    { rating: 5, title: "Must have!", body: "Been using this for months. Best in its category." },
    { rating: 4, title: "Good but...", body: "Would be 5 stars if it had dark mode support." },
    { rating: 5, title: "Excellent", body: "Fast, reliable, and beautifully designed." },
  ];

  const reviews: any[] = [];
  const included: any[] = [];

  for (let i = 0; i < limit; i++) {
    const idx = Math.floor(rng() * reviewTexts.length);
    const template = reviewTexts[idx];
    const reviewId = `review-${appId}-${i}`;
    const daysAgo = Math.floor(rng() * 90);
    const createdDate = new Date(Date.now() - daysAgo * 86400000).toISOString();
    const territory = territories[Math.floor(rng() * territories.length)];

    const review: any = {
      type: "customerReviews",
      id: reviewId,
      attributes: {
        rating: template.rating,
        title: template.title,
        body: template.body,
        reviewerNickname: `user_${Math.floor(rng() * 10000)}`,
        createdDate,
        territory,
      },
      relationships: {
        response: { links: { related: `${baseUrl}/v1/customerReviews/${reviewId}/response` } },
      },
      links: { self: `${baseUrl}/v1/customerReviews/${reviewId}` },
    };

    // 30% chance of having a developer response
    if (rng() < 0.3 && includeResponse) {
      const responseId = `response-${reviewId}`;
      review.relationships.response.data = { type: "customerReviewResponses", id: responseId };
      included.push({
        type: "customerReviewResponses",
        id: responseId,
        attributes: {
          responseBody: "Thank you for your feedback! We're constantly working to improve.",
          lastModifiedDate: new Date(Date.now() - (daysAgo - 1) * 86400000).toISOString(),
          state: "PUBLISHED",
        },
      });
    }

    reviews.push(review);
  }

  if (sort === "-rating") reviews.sort((a: any, b: any) => b.attributes.rating - a.attributes.rating);
  else if (sort === "rating") reviews.sort((a: any, b: any) => a.attributes.rating - b.attributes.rating);

  const result: any = {
    data: reviews,
    links: { self: `${baseUrl}/v1/apps/${appId}/customerReviews?limit=${limit}` },
    meta: { paging: { total: reviews.length, limit } },
  };
  if (includeResponse && included.length > 0) result.included = included;

  return c.json(result);
});

// POST /v1/customerReviewResponses
app.post("/v1/customerReviewResponses", async (c) => {
  const body = await c.req.json();
  const responseBody = body?.data?.attributes?.responseBody;
  const reviewId = body?.data?.relationships?.review?.data?.id;

  if (!responseBody || !reviewId) {
    return c.json({ errors: [{ status: "400", code: "PARAMETER_ERROR", title: "Missing responseBody or review relationship." }] }, 400);
  }

  return c.json({
    data: {
      type: "customerReviewResponses",
      id: `response-${reviewId}`,
      attributes: {
        responseBody,
        lastModifiedDate: new Date().toISOString(),
        state: "PENDING_PUBLISH",
      },
    },
  }, 201);
});

// ── Subscription Groups ──
// GET /v1/apps/:id/subscriptionGroups
app.get("/v1/apps/:id/subscriptionGroups", (c) => {
  const appId = c.req.param("id");
  const baseUrl = `http://localhost:${PORT}`;

  const a = APPS.find((app) => app.appleId === appId);
  if (!a) {
    return c.json({ errors: [{ status: "404", code: "NOT_FOUND", title: "App not found." }] }, 404);
  }

  const groups = [
    { id: `${appId}-group-1`, referenceName: `${a.title} Premium` },
    { id: `${appId}-group-2`, referenceName: `${a.title} Pro` },
  ];

  return c.json({
    data: groups.map((g) => ({
      type: "subscriptionGroups",
      id: g.id,
      attributes: { referenceName: g.referenceName },
      relationships: {
        subscriptions: {
          links: { related: `${baseUrl}/v1/subscriptionGroups/${g.id}/subscriptions` },
        },
      },
      links: { self: `${baseUrl}/v1/subscriptionGroups/${g.id}` },
    })),
    links: { self: `${baseUrl}/v1/apps/${appId}/subscriptionGroups` },
    meta: { paging: { total: groups.length, limit: 200 } },
  });
});

// GET /v1/subscriptionGroups/:groupId/subscriptions
app.get("/v1/subscriptionGroups/:groupId/subscriptions", (c) => {
  const groupId = c.req.param("groupId");
  const baseUrl = `http://localhost:${PORT}`;

  const periods: Array<"ONE_WEEK" | "ONE_MONTH" | "THREE_MONTHS" | "SIX_MONTHS" | "ONE_YEAR"> =
    ["ONE_WEEK", "ONE_MONTH", "THREE_MONTHS", "SIX_MONTHS", "ONE_YEAR"];

  const subs = [
    { name: "Monthly", productId: `${groupId}.monthly`, period: "ONE_MONTH" as const, level: 1 },
    { name: "Yearly", productId: `${groupId}.yearly`, period: "ONE_YEAR" as const, level: 2 },
  ];

  return c.json({
    data: subs.map((s, i) => ({
      type: "subscriptions",
      id: `${groupId}-sub-${i}`,
      attributes: {
        name: s.name,
        productId: s.productId,
        state: "APPROVED",
        familySharable: false,
        subscriptionPeriod: s.period,
        reviewNote: null,
        groupLevel: s.level,
      },
      links: { self: `${baseUrl}/v1/subscriptions/${groupId}-sub-${i}` },
    })),
    links: { self: `${baseUrl}/v1/subscriptionGroups/${groupId}/subscriptions` },
    meta: { paging: { total: subs.length, limit: 200 } },
  });
});

// ── In-App Purchases v2 ──
// GET /v1/apps/:id/inAppPurchasesV2
app.get("/v1/apps/:id/inAppPurchasesV2", (c) => {
  const appId = c.req.param("id");
  const baseUrl = `http://localhost:${PORT}`;

  const a = APPS.find((app) => app.appleId === appId);
  if (!a) {
    return c.json({ errors: [{ status: "404", code: "NOT_FOUND", title: "App not found." }] }, 404);
  }

  const iaps = [
    { name: "Remove Ads", productId: `${a.sku}.removeads`, type: "NON_CONSUMABLE" as const },
    { name: "50 Coins", productId: `${a.sku}.coins50`, type: "CONSUMABLE" as const },
    { name: "100 Coins", productId: `${a.sku}.coins100`, type: "CONSUMABLE" as const },
    { name: "Premium Theme Pack", productId: `${a.sku}.themes`, type: "NON_CONSUMABLE" as const },
  ];

  return c.json({
    data: iaps.map((p, i) => ({
      type: "inAppPurchases",
      id: `${appId}-iap-${i}`,
      attributes: {
        name: p.name,
        productId: p.productId,
        inAppPurchaseType: p.type,
        state: "APPROVED",
        reviewNote: null,
        familySharable: false,
        contentHosting: false,
      },
      links: { self: `${baseUrl}/v2/inAppPurchases/${appId}-iap-${i}` },
    })),
    links: { self: `${baseUrl}/v1/apps/${appId}/inAppPurchasesV2` },
    meta: { paging: { total: iaps.length, limit: 200 } },
  });
});

// ── Performance Metrics ──
// GET /v1/apps/:id/perfPowerMetrics
// Real API returns application/vnd.apple.xcode-metrics+json with a non-JSON:API structure
app.get("/v1/apps/:id/perfPowerMetrics", (c) => {
  const appId = c.req.param("id");
  const filterMetricType = c.req.query("filter[metricType]");

  const a = APPS.find((app) => app.appleId === appId);
  if (!a) {
    return c.json({ errors: [{ status: "404", code: "NOT_FOUND", title: "App not found." }] }, 404);
  }

  const rng = seededRandom(dateToSeed(appId + "perf"));
  const versions = ["1.0", "1.1", "1.2", "2.0", "2.1"];

  const metricDefs: { category: string; metric: string; unit: string; unitId: string; gen50: () => number; gen90: () => number }[] = [
    { category: "LAUNCH", metric: "launchTime", unit: "ms", unitId: "milliseconds", gen50: () => 600 + Math.floor(rng() * 500), gen90: () => 1200 + Math.floor(rng() * 1000) },
    { category: "HANG", metric: "hangTime", unit: "ms", unitId: "milliseconds", gen50: () => Math.floor(rng() * 200), gen90: () => Math.floor(rng() * 500) },
    { category: "MEMORY", metric: "peakMemory", unit: "MB", unitId: "megabytes", gen50: () => 50 + Math.floor(rng() * 150), gen90: () => 100 + Math.floor(rng() * 300) },
    { category: "DISK", metric: "diskWrites", unit: "MB", unitId: "megabytes", gen50: () => 5 + Math.floor(rng() * 20), gen90: () => 15 + Math.floor(rng() * 40) },
    { category: "BATTERY", metric: "batteryUsage", unit: "%", unitId: "percent", gen50: () => 1 + Math.floor(rng() * 5), gen90: () => 3 + Math.floor(rng() * 8) },
    { category: "ANIMATION", metric: "scrollHitchRate", unit: "ms/s", unitId: "milliseconds_per_second", gen50: () => Math.floor(rng() * 10), gen90: () => Math.floor(rng() * 25) },
    { category: "TERMINATION", metric: "backgroundExits", unit: "count", unitId: "count", gen50: () => Math.floor(rng() * 3), gen90: () => Math.floor(rng() * 8) },
  ];

  let filtered = metricDefs;
  if (filterMetricType) {
    filtered = filtered.filter((m) => m.category === filterMetricType);
  }

  const metricCategories = filtered.map((m) => ({
    identifier: m.category,
    metrics: [{
      identifier: m.metric,
      unit: { displayName: m.unit, identifier: m.unitId },
      datasets: [
        {
          filterCriteria: { device: "all_iphones", deviceMarketingName: "All iPhones", percentile: "percentile.fifty" },
          points: versions.map((v) => ({ value: m.gen50(), version: v })),
        },
        {
          filterCriteria: { device: "all_iphones", deviceMarketingName: "All iPhones", percentile: "percentile.ninety" },
          points: versions.map((v) => ({ value: m.gen90(), version: v })),
        },
      ],
    }],
  }));

  // Build regression insights for the latest version
  const latestVersion = versions[versions.length - 1];
  const regressions = filtered.slice(0, 1).map((m) => ({
    latestVersion,
    maxLatestVersionValue: m.gen90(),
    metric: m.metric,
    metricCategory: m.category,
    populations: [
      { deltaPercentage: 5 + Math.floor(rng() * 15), device: "all_iphones", latestVersionValue: m.gen50(), percentile: "percentile.fifty", referenceAverageValue: m.gen50() * 0.9, summaryString: `Increased across iPhone (All)` },
      { deltaPercentage: 8 + Math.floor(rng() * 20), device: "all_iphones", latestVersionValue: m.gen90(), percentile: "percentile.ninety", referenceAverageValue: m.gen90() * 0.85, summaryString: `Increased across iPhone (All)` },
    ],
    referenceVersions: versions.slice(0, -1),
    summaryString: `Performance metric trended up between app versions.`,
  }));

  c.header("Content-Type", "application/vnd.apple.xcode-metrics+json");
  return c.json({
    version: "1.0.0",
    insights: { regressions, trendingUp: [] },
    productData: [{
      platform: "iOS",
      metricCategories,
    }],
  });
});

// ── Error handler ──
app.notFound((c) => {
  return c.json(
    { errors: [{ status: "404", code: "NOT_FOUND", title: `Route not found: ${c.req.method} ${c.req.path}` }] },
    404
  );
});

export { app };

const PORT = parseInt(process.env.PORT || "3001");

if (process.env.NODE_ENV !== "test") {
  const server = serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`\n  StoreApiMock running on http://localhost:${info.port}\n`);
  console.log("  ── Apple App Store Connect ──");
  console.log("    GET  /v1/apps");
  console.log("    GET  /v1/apps/:id");
  console.log("    GET  /v1/apps/:id/appStoreVersions");
  console.log("    GET  /v1/salesReports");
  console.log("    GET  /v1/financeReports");
  console.log("    POST /v1/analyticsReportRequests");
  console.log("    GET  /v1/analyticsReportRequests/:id");
  console.log("    GET  /v1/analyticsReportRequests/:id/reports");
  console.log("    GET  /v1/analyticsReports/:reportId/instances");
  console.log("    GET  /v1/analyticsReportInstances/:instanceId/segments");
  console.log("    GET  /v1/apps/:id/customerReviews");
  console.log("    POST /v1/customerReviewResponses");
  console.log("    GET  /v1/apps/:id/subscriptionGroups");
  console.log("    GET  /v1/subscriptionGroups/:id/subscriptions");
  console.log("    GET  /v1/apps/:id/inAppPurchasesV2");
  console.log("    GET  /v1/apps/:id/perfPowerMetrics");
  console.log("");
  console.log("  ── Google Play Developer ──");
  console.log("    POST /oauth2/token");
  console.log("    GET  /androidpublisher/v3/applications/:pkg/monetization/subscriptions");
  console.log("    GET  /androidpublisher/v3/applications/:pkg/inappproducts");
  console.log("    GET  /androidpublisher/v3/applications/:pkg/orders/:orderId");
  console.log("    GET  /androidpublisher/v3/applications/:pkg/purchases/subscriptionsv2/tokens/:token");
  console.log("    GET  /androidpublisher/v3/applications/:pkg/purchases/products/:id/tokens/:token");
  console.log("    GET  /androidpublisher/v3/applications/:pkg/purchases/voidedpurchases");
  console.log("    POST /v1beta1/apps/:pkg/:metricSet:query");
  console.log("    GET  /gcs/pubsite_prod_rev/:id/sales/salesreport_:YYYYMM.csv");
  console.log("    GET  /gcs/pubsite_prod_rev/:id/earnings/earnings_:YYYYMM.csv");
  console.log("    GET  /androidpublisher/v3/applications/:pkg/reviews");
  console.log("    POST /androidpublisher/v3/applications/:pkg/reviews/:id:reply");
  console.log("    POST /androidpublisher/v3/applications/:pkg/edits");
  console.log("    GET  /androidpublisher/v3/applications/:pkg/edits/:editId/tracks");
  console.log("");
});

// Graceful shutdown
const shutdown = () => {
  console.log("\n  Shutting down...");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
}
