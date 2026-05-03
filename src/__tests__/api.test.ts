import { describe, it, expect, beforeAll } from "vitest";
import { app } from "../index.js";

function makeJwt(payloadOverrides: Record<string, any> = {}) {
  const header = { alg: "ES256", kid: "TESTKEY123", typ: "JWT" };
  const payload = {
    iss: "test-issuer",
    aud: "appstoreconnect-v1",
    exp: Math.floor(Date.now() / 1000) + 1200,
    ...payloadOverrides,
  };
  const enc = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${enc(header)}.${enc(payload)}.fakesignature`;
}

const JWT = makeJwt();

const GOOGLE_TOKEN = "ya29.mock-test-token";

function appleGet(path: string) {
  return app.request(path, { headers: { Authorization: `Bearer ${JWT}` } });
}

function googleGet(path: string) {
  return app.request(path, { headers: { Authorization: `Bearer ${GOOGLE_TOKEN}` } });
}

function googlePost(path: string, body?: any) {
  return app.request(path, {
    method: "POST",
    headers: { Authorization: `Bearer ${GOOGLE_TOKEN}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

// ═══════════════════════════════════════════════════════════
// Health
// ═══════════════════════════════════════════════════════════
describe("Health check", () => {
  it("GET /health returns ok", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.service).toBe("storeapimock");
    expect(json.apis).toContain("apple-app-store-connect");
    expect(json.apis).toContain("google-play-developer");
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Auth
// ═══════════════════════════════════════════════════════════
describe("Apple Auth", () => {
  it("rejects request without Authorization header", async () => {
    const res = await app.request("/v1/apps");
    expect(res.status).toBe(401);
  });

  it("rejects invalid JWT (wrong alg)", async () => {
    const header = { alg: "RS256", kid: "X", typ: "JWT" };
    const payload = { iss: "test", aud: "appstoreconnect-v1", exp: Math.floor(Date.now() / 1000) + 600 };
    const enc = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");
    const badJwt = `${enc(header)}.${enc(payload)}.fake`;
    const res = await app.request("/v1/apps", { headers: { Authorization: `Bearer ${badJwt}` } });
    expect(res.status).toBe(401);
  });

  it("rejects expired JWT", async () => {
    const expiredJwt = makeJwt({ exp: Math.floor(Date.now() / 1000) - 100 });
    const res = await app.request("/v1/apps", { headers: { Authorization: `Bearer ${expiredJwt}` } });
    expect(res.status).toBe(401);
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Apps
// ═══════════════════════════════════════════════════════════
describe("Apple /v1/apps", () => {
  it("lists apps", async () => {
    const res = await appleGet("/v1/apps");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeGreaterThan(0);
    expect(json.data[0].type).toBe("apps");
    expect(json.data[0].attributes.name).toBeDefined();
    expect(json.data[0].attributes.bundleId).toBeDefined();
  });

  it("filters by bundleId", async () => {
    const res = await appleGet("/v1/apps?filter[bundleId]=com.example.weatherapp");
    const json = await res.json();
    expect(json.data.length).toBe(1);
    expect(json.data[0].attributes.bundleId).toBe("com.example.weatherapp");
  });

  it("gets a single app", async () => {
    const res = await appleGet("/v1/apps/1234567890");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.id).toBe("1234567890");
  });

  it("returns 404 for unknown app", async () => {
    const res = await appleGet("/v1/apps/nonexistent");
    expect(res.status).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════
// Apple App Store Versions
// ═══════════════════════════════════════════════════════════
describe("Apple /v1/appStoreVersions", () => {
  it("lists versions for an app", async () => {
    const res = await appleGet("/v1/apps/1234567890/appStoreVersions");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeGreaterThan(0);
    expect(json.data[0].type).toBe("appStoreVersions");
  });

  it("filters by appStoreState", async () => {
    const res = await appleGet("/v1/apps/1234567890/appStoreVersions?filter[appStoreState]=READY_FOR_SALE");
    const json = await res.json();
    json.data.forEach((v: any) => expect(v.attributes.appStoreState).toBe("READY_FOR_SALE"));
  });

  it("flat endpoint requires filter[app]", async () => {
    const res = await appleGet("/v1/appStoreVersions");
    expect(res.status).toBe(400);
  });

  it("flat endpoint with filter[app]", async () => {
    const res = await appleGet("/v1/appStoreVersions?filter[app]=1234567890");
    expect(res.status).toBe(200);
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Sales Reports
// ═══════════════════════════════════════════════════════════
describe("Apple /v1/salesReports", () => {
  it("returns gzip data", async () => {
    const res = await appleGet("/v1/salesReports?filter[vendorNumber]=85555555&filter[reportType]=SALES&filter[reportSubType]=SUMMARY&filter[frequency]=DAILY&filter[reportDate]=2026-03-15");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/a-gzip");
    const buf = await res.arrayBuffer();
    expect(buf.byteLength).toBeGreaterThan(0);
  });

  it("returns 400 for missing params", async () => {
    const res = await appleGet("/v1/salesReports?filter[vendorNumber]=85555555");
    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid reportType", async () => {
    const res = await appleGet("/v1/salesReports?filter[vendorNumber]=85555555&filter[reportType]=INVALID&filter[reportSubType]=SUMMARY&filter[frequency]=DAILY&filter[reportDate]=2026-03-15");
    expect(res.status).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Finance Reports
// ═══════════════════════════════════════════════════════════
describe("Apple /v1/financeReports", () => {
  it("returns gzip data", async () => {
    const res = await appleGet("/v1/financeReports?filter[vendorNumber]=85555555&filter[regionCode]=ZZ&filter[reportDate]=2026-03&filter[reportType]=FINANCIAL");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/a-gzip");
  });

  it("returns 400 for missing params", async () => {
    const res = await appleGet("/v1/financeReports");
    expect(res.status).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Analytics Reports (async flow)
// ═══════════════════════════════════════════════════════════
describe("Apple Analytics Reports", () => {
  let requestId: string;

  it("creates a report request", async () => {
    const res = await app.request("/v1/analyticsReportRequests", {
      method: "POST",
      headers: { Authorization: `Bearer ${JWT}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        data: {
          type: "analyticsReportRequests",
          attributes: { accessType: "ONGOING" },
          relationships: { app: { data: { type: "apps", id: "1234567890" } } },
        },
      }),
    });
    expect(res.status).toBe(201);
    const json = await res.json();
    requestId = json.data.id;
    expect(requestId).toBeDefined();
  });

  it("gets report request status", async () => {
    const res = await appleGet(`/v1/analyticsReportRequests/${requestId}`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.attributes.accessType).toBe("ONGOING");
  });

  it("lists reports for a request", async () => {
    const res = await appleGet(`/v1/analyticsReportRequests/${requestId}/reports`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeGreaterThan(0);
  });

  it("returns 404 for unknown request", async () => {
    const res = await appleGet("/v1/analyticsReportRequests/nonexistent");
    expect(res.status).toBe(404);
  });

  it("gets report instances", async () => {
    const res = await appleGet("/v1/analyticsReports/some-report-id/instances");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeGreaterThan(0);
  });

  it("gets report segments with download URL", async () => {
    const res = await appleGet("/v1/analyticsReportInstances/some-instance-id/segments");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data[0].attributes.url).toBeDefined();
  });

  it("downloads TSV data (no auth required)", async () => {
    const res = await app.request("/mock-downloads/rr-downloads-instance-1.tsv");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text.length).toBeGreaterThan(0);
    expect(text).toContain("Date");
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Customer Reviews
// ═══════════════════════════════════════════════════════════
describe("Apple /v1/apps/:id/customerReviews", () => {
  it("returns reviews for an app", async () => {
    const res = await appleGet("/v1/apps/1234567890/customerReviews?limit=5");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeLessThanOrEqual(5);
    expect(json.data[0].attributes.rating).toBeDefined();
  });

  it("returns 404 for unknown app", async () => {
    const res = await appleGet("/v1/apps/nonexistent/customerReviews");
    expect(res.status).toBe(404);
  });

  it("includes developer responses when requested", async () => {
    const res = await appleGet("/v1/apps/1234567890/customerReviews?limit=20&include=response");
    expect(res.status).toBe(200);
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Review Responses
// ═══════════════════════════════════════════════════════════
describe("Apple POST /v1/customerReviewResponses", () => {
  it("creates a review response", async () => {
    const res = await app.request("/v1/customerReviewResponses", {
      method: "POST",
      headers: { Authorization: `Bearer ${JWT}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        data: {
          type: "customerReviewResponses",
          attributes: { responseBody: "Thank you!" },
          relationships: { review: { data: { type: "customerReviews", id: "review-123" } } },
        },
      }),
    });
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.data.attributes.responseBody).toBe("Thank you!");
  });

  it("returns 400 for missing body", async () => {
    const res = await app.request("/v1/customerReviewResponses", {
      method: "POST",
      headers: { Authorization: `Bearer ${JWT}`, "Content-Type": "application/json" },
      body: JSON.stringify({ data: { type: "customerReviewResponses", attributes: {} } }),
    });
    expect(res.status).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Subscription Groups
// ═══════════════════════════════════════════════════════════
describe("Apple Subscription Groups", () => {
  it("lists subscription groups for an app", async () => {
    const res = await appleGet("/v1/apps/1234567890/subscriptionGroups");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeGreaterThan(0);
  });

  it("returns 404 for unknown app", async () => {
    const res = await appleGet("/v1/apps/nonexistent/subscriptionGroups");
    expect(res.status).toBe(404);
  });

  it("lists subscriptions in a group", async () => {
    const res = await appleGet("/v1/subscriptionGroups/1234567890-group-1/subscriptions");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeGreaterThan(0);
    expect(json.data[0].attributes.productId).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════
// Apple In-App Purchases v2
// ═══════════════════════════════════════════════════════════
describe("Apple /v1/apps/:id/inAppPurchasesV2", () => {
  it("lists IAPs for an app", async () => {
    const res = await appleGet("/v1/apps/1234567890/inAppPurchasesV2");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.length).toBeGreaterThan(0);
    expect(json.data[0].attributes.inAppPurchaseType).toBeDefined();
  });

  it("returns 404 for unknown app", async () => {
    const res = await appleGet("/v1/apps/nonexistent/inAppPurchasesV2");
    expect(res.status).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════
// Apple Performance Metrics
// ═══════════════════════════════════════════════════════════
describe("Apple /v1/apps/:id/perfPowerMetrics", () => {
  it("returns performance metrics for an app", async () => {
    const res = await appleGet("/v1/apps/1234567890/perfPowerMetrics");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.productData).toBeDefined();
    expect(json.productData[0].metricCategories.length).toBeGreaterThan(0);
  });

  it("filters by metricType", async () => {
    const res = await appleGet("/v1/apps/1234567890/perfPowerMetrics?filter[metricType]=LAUNCH");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.productData[0].metricCategories.length).toBe(1);
    expect(json.productData[0].metricCategories[0].identifier).toBe("LAUNCH");
  });

  it("returns 404 for unknown app", async () => {
    const res = await appleGet("/v1/apps/nonexistent/perfPowerMetrics");
    expect(res.status).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════
// Google OAuth2
// ═══════════════════════════════════════════════════════════
describe("Google OAuth2 token exchange", () => {
  it("exchanges client_credentials grant", async () => {
    const res = await app.request("/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.access_token).toBeDefined();
    expect(json.token_type).toBe("Bearer");
    expect(json.expires_in).toBe(3600);
  });

  it("exchanges JWT bearer grant", async () => {
    const saHeader = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const saPayload = Buffer.from(JSON.stringify({
      iss: "svc@project.iam.gserviceaccount.com",
      scope: "https://www.googleapis.com/auth/androidpublisher",
      aud: "https://oauth2.googleapis.com/token",
      exp: Math.floor(Date.now() / 1000) + 3600,
    })).toString("base64url");
    const assertion = `${saHeader}.${saPayload}.fakesig`;

    const res = await app.request("/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${assertion}`,
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.access_token.startsWith("ya29.")).toBe(true);
  });

  it("rejects unsupported grant type", async () => {
    const res = await app.request("/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=unsupported",
    });
    expect(res.status).toBe(400);
  });
});

// ═══════════════════════════════════════════════════════════
// Google Auth (Bearer validation)
// ═══════════════════════════════════════════════════════════
describe("Google Auth", () => {
  it("rejects request without Bearer token", async () => {
    const res = await app.request("/androidpublisher/v3/applications/com.example.weatherapp/monetization/subscriptions");
    expect(res.status).toBe(401);
  });

  it("accepts ya29.* token", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/monetization/subscriptions");
    expect(res.status).toBe(200);
  });
});

// ═══════════════════════════════════════════════════════════
// Google Subscriptions
// ═══════════════════════════════════════════════════════════
describe("Google Subscriptions", () => {
  it("lists subscriptions for a package", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/monetization/subscriptions");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.subscriptions.length).toBeGreaterThan(0);
    expect(json.subscriptions[0].productId).toBeDefined();
  });

  it("gets a single subscription", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/monetization/subscriptions/premium_monthly");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.productId).toBe("premium_monthly");
  });

  it("returns 404 for unknown subscription", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/monetization/subscriptions/nonexistent");
    expect(res.status).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════
// Google In-App Products
// ═══════════════════════════════════════════════════════════
describe("Google In-App Products", () => {
  it("lists in-app products", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/inappproducts");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.inappproduct.length).toBeGreaterThan(0);
  });

  it("gets a single product", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/inappproducts/premium_unlock");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.sku).toBe("premium_unlock");
  });

  it("returns 404 for unknown product", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/inappproducts/nonexistent");
    expect(res.status).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════
// Google Orders
// ═══════════════════════════════════════════════════════════
describe("Google Orders", () => {
  it("gets order details", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/orders/GPA.1234-5678-9012-3456");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.orderId).toBe("GPA.1234-5678-9012-3456");
    expect(json.state).toBe("PROCESSED");
  });
});

// ═══════════════════════════════════════════════════════════
// Google Purchases
// ═══════════════════════════════════════════════════════════
describe("Google Purchases", () => {
  it("verifies subscription v2", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/purchases/subscriptionsv2/tokens/abc123");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.subscriptionState).toBeDefined();
    expect(json.lineItems.length).toBeGreaterThan(0);
  });

  it("verifies one-time product purchase", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/purchases/products/premium_unlock/tokens/xyz789");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.purchaseState).toBeDefined();
  });

  it("lists voided purchases", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/purchases/voidedpurchases?maxResults=5");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.voidedPurchases.length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════
// Google Reviews
// ═══════════════════════════════════════════════════════════
describe("Google Reviews", () => {
  it("lists reviews", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/reviews?maxResults=5");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.reviews.length).toBeLessThanOrEqual(5);
    expect(json.reviews[0].reviewId).toBeDefined();
  });

  it("gets a single review", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/reviews/gp_com_example_weatherapp_0000");
    expect(res.status).toBe(200);
  });

  it("returns 404 for unknown review", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/reviews/nonexistent");
    expect(res.status).toBe(404);
  });

  it("replies to a review", async () => {
    const res = await app.request("/androidpublisher/v3/applications/com.example.weatherapp/reviews/review-123:reply", {
      method: "POST",
      headers: { Authorization: `Bearer ${GOOGLE_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ replyText: "Thank you!" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.result.replyText).toBe("Thank you!");
  });
});

// ═══════════════════════════════════════════════════════════
// Google Edits
// ═══════════════════════════════════════════════════════════
describe("Google Edits", () => {
  it("creates an edit", async () => {
    const res = await app.request("/androidpublisher/v3/applications/com.example.weatherapp/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${GOOGLE_TOKEN}` },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.id).toBeDefined();
  });

  it("lists tracks", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/edits/edit-123/tracks");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.tracks.length).toBeGreaterThan(0);
  });

  it("gets a specific track", async () => {
    const res = await googleGet("/androidpublisher/v3/applications/com.example.weatherapp/edits/edit-123/tracks/production");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.track).toBe("production");
  });
});

// ═══════════════════════════════════════════════════════════
// Google Play Developer Reporting API
// ═══════════════════════════════════════════════════════════
describe("Google Vitals Metrics", () => {
  it("queries crash rate metrics", async () => {
    const res = await googlePost(
      "/v1beta1/apps/com.example.weatherapp/crashRateMetricSet:query",
      {
        timelineSpec: {
          aggregationPeriod: "DAILY",
          startTime: { year: 2026, month: 3, day: 1 },
          endTime: { year: 2026, month: 3, day: 3 },
        },
        dimensions: ["apiLevel"],
      }
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.rows.length).toBeGreaterThan(0);
    expect(json.rows[0].metrics.length).toBeGreaterThan(0);
  });

  it("queries ANR rate metrics", async () => {
    const res = await googlePost(
      "/v1beta1/apps/com.example.weatherapp/anrRateMetricSet:query",
      {
        timelineSpec: {
          aggregationPeriod: "DAILY",
          startTime: { year: 2026, month: 3, day: 1 },
          endTime: { year: 2026, month: 3, day: 3 },
        },
      }
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.rows.length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════
// Google GCS Bulk Reports
// ═══════════════════════════════════════════════════════════
describe("Google GCS Reports", () => {
  it("lists available sales reports", async () => {
    const res = await googleGet("/gcs/pubsite_prod_rev/12345678/sales/");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.files.length).toBeGreaterThan(0);
  });

  it("downloads sales report CSV", async () => {
    const res = await googleGet("/gcs/pubsite_prod_rev/12345678/sales/salesreport_202603.csv");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Order Number");
  });

  it("downloads earnings report CSV", async () => {
    const res = await googleGet("/gcs/pubsite_prod_rev/12345678/earnings/earnings_202603.csv");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Description");
  });

  it("returns 404 for invalid sales filename", async () => {
    const res = await googleGet("/gcs/pubsite_prod_rev/12345678/sales/invalid.csv");
    expect(res.status).toBe(404);
  });
});

// ═══════════════════════════════════════════════════════════
// Determinism
// ═══════════════════════════════════════════════════════════
describe("Determinism", () => {
  it("returns same data for identical requests", async () => {
    const res1 = await appleGet("/v1/apps/1234567890/customerReviews?limit=3");
    const res2 = await appleGet("/v1/apps/1234567890/customerReviews?limit=3");
    const json1 = await res1.json();
    const json2 = await res2.json();
    expect(json1.data[0].id).toBe(json2.data[0].id);
    expect(json1.data[0].attributes.rating).toBe(json2.data[0].attributes.rating);
  });
});

// ═══════════════════════════════════════════════════════════
// 404 handler
// ═══════════════════════════════════════════════════════════
describe("404 handler", () => {
  it("returns JSON error for unknown routes (with auth)", async () => {
    const res = await appleGet("/v1/nonexistent");
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.errors).toBeDefined();
  });

  it("returns 404 for unknown routes without auth on non-v1 paths", async () => {
    const res = await app.request("/nonexistent");
    expect(res.status).toBe(404);
  });
});