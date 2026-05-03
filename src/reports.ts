import { gzipSync } from "node:zlib";
import { APPS, SUBSCRIPTIONS, COUNTRIES, DEVICES, PRODUCT_TYPE_IDS, seededRandom, formatDate, dateToSeed } from "./data.js";

// ── Sales Report Generator ──

const SALES_HEADER = [
  "Provider", "Provider Country", "SKU", "Developer", "Title", "Version",
  "Product Type Identifier", "Units", "Developer Proceeds (per unit)", "Begin Date",
  "End Date", "Customer Currency", "Country Code", "Currency of Proceeds",
  "Apple Identifier", "Customer Price", "Promo Code", "Parent Identifier",
  "Subscription", "Period", "Category", "CMB", "Supported Platforms", "Device",
  "Preserved Pricing", "Proceeds Reason", "Client", "Order Type",
].join("\t");

export interface SalesReportParams {
  vendorNumber: string;
  reportType: string;
  reportSubType: string;
  frequency: string;
  reportDate: string;
}

export function generateSalesReport(params: SalesReportParams): Buffer {
  const { reportType, reportDate, frequency } = params;
  const rand = seededRandom(dateToSeed(reportDate));

  const lines: string[] = [SALES_HEADER];

  if (reportType === "SALES") {
    lines.push(...generateSalesSummary(reportDate, frequency, rand));
  } else if (reportType === "SUBSCRIPTION") {
    lines.push(...generateSubscriptionReport(reportDate, rand));
  } else if (reportType === "SUBSCRIPTION_EVENT") {
    lines.push(...generateSubscriptionEventReport(reportDate, rand));
  } else if (reportType === "PRE_ORDER") {
    lines.push(...generatePreOrderReport(reportDate, rand));
  }

  const tsv = lines.join("\n");
  return gzipSync(Buffer.from(tsv, "utf-8"));
}

function generateSalesSummary(reportDate: string, frequency: string, rand: () => number): string[] {
  const rows: string[] = [];
  const endDate = reportDate;
  const beginDate = frequency === "DAILY" ? reportDate : reportDate + "-01";

  for (const app of APPS) {
    for (const country of COUNTRIES) {
      const units = Math.floor(rand() * 200) + 1;
      const proceeds = (units * app.price * 0.7).toFixed(2);
      const device = DEVICES[Math.floor(rand() * DEVICES.length)];

      rows.push([
        "APPLE", country.code, app.sku, app.developer, app.title, "1.0",
        PRODUCT_TYPE_IDS.paid_app, units, proceeds, beginDate,
        endDate, country.currency, country.code, "USD",
        app.appleId, app.price.toFixed(2), "", "",
        "", "", app.category, "", "iOS", device,
        "", "", "", "",
      ].join("\t"));
    }

    // IAP rows
    const iapUnits = Math.floor(rand() * 50);
    if (iapUnits > 0) {
      rows.push([
        "APPLE", "US", app.sku + ".iap", app.developer, app.title + " - Premium Unlock", "1.0",
        PRODUCT_TYPE_IDS.iap, iapUnits, (iapUnits * 1.99 * 0.7).toFixed(2), beginDate,
        endDate, "USD", "US", "USD",
        app.appleId, "1.99", "", app.sku,
        "", "", app.category, "", "iOS", "iPhone",
        "", "", "", "",
      ].join("\t"));
    }
  }

  return rows;
}

function generateSubscriptionReport(reportDate: string, rand: () => number): string[] {
  const rows: string[] = [];

  for (const sub of SUBSCRIPTIONS) {
    for (const country of COUNTRIES.slice(0, 5)) {
      const activeStandard = Math.floor(rand() * 500) + 10;
      const activeTrial = Math.floor(rand() * 100);
      const device = DEVICES[Math.floor(rand() * DEVICES.length)];

      // Active standard price subscribers
      rows.push([
        "APPLE", country.code, sub.sku, "Example Dev LLC", sub.title, "1.0",
        PRODUCT_TYPE_IDS.auto_renewable_sub, activeStandard, (activeStandard * sub.price * 0.7).toFixed(2), reportDate,
        reportDate, country.currency, country.code, "USD",
        "", sub.price.toFixed(2), "", sub.parentSku,
        "Renewal", sub.period, "Health & Fitness", "", "iOS", device,
        "", "", "", "",
      ].join("\t"));

      // Free trial subscribers
      if (activeTrial > 0) {
        rows.push([
          "APPLE", country.code, sub.sku, "Example Dev LLC", sub.title, "1.0",
          PRODUCT_TYPE_IDS.free_sub, activeTrial, "0.00", reportDate,
          reportDate, country.currency, country.code, "USD",
          "", "0.00", "", sub.parentSku,
          "Free Trial", sub.period, "Health & Fitness", "", "iOS", device,
          "", "", "", "",
        ].join("\t"));
      }
    }
  }

  return rows;
}

function generateSubscriptionEventReport(reportDate: string, rand: () => number): string[] {
  const rows: string[] = [];
  const events = ["Subscribe", "Cancel", "Renew", "Crossgrade", "Downgrade"];

  for (const sub of SUBSCRIPTIONS) {
    for (const event of events) {
      const count = Math.floor(rand() * 50) + 1;
      rows.push([
        "APPLE", "US", sub.sku, "Example Dev LLC", sub.title, "1.0",
        PRODUCT_TYPE_IDS.auto_renewable_sub, count, "0.00", reportDate,
        reportDate, "USD", "US", "USD",
        "", sub.price.toFixed(2), "", sub.parentSku,
        event, sub.period, "Health & Fitness", "", "iOS", "iPhone",
        "", "", "", "",
      ].join("\t"));
    }
  }

  return rows;
}

function generatePreOrderReport(reportDate: string, rand: () => number): string[] {
  const rows: string[] = [];
  const app = APPS[0];
  const preOrders = Math.floor(rand() * 30) + 1;

  rows.push([
    "APPLE", "US", app.sku, app.developer, app.title, "2.0",
    PRODUCT_TYPE_IDS.paid_app, preOrders, "0.00", reportDate,
    reportDate, "USD", "US", "USD",
    app.appleId, app.price.toFixed(2), "", "",
    "", "", app.category, "", "iPhone", "iOS",
    "", "", "", "",
  ].join("\t"));

  return rows;
}

// ── Finance Report Generator ──

const FINANCE_HEADER = [
  "Start Date", "End Date", "UPC", "ISRC / ISBN", "Vendor Identifier", "Quantity",
  "Partner Share", "Extended Partner Share", "Partner Share Currency",
  "Sale or Return", "Apple Identifier", "Artist / Show / Developer / Author",
  "Title", "Label / Studio / Network / Developer / Publisher", "Grid",
  "Product Type Identifier", "ISAN / Other Identifier", "Country of Sale",
  "Pre-order Flag", "Promo Code", "Customer Price", "Customer Currency",
].join("\t");

export interface FinanceReportParams {
  vendorNumber: string;
  regionCode: string;
  reportDate: string; // YYYY-MM
  reportType: string;
}

export function generateFinanceReport(params: FinanceReportParams): Buffer {
  const { regionCode, reportDate } = params;
  const rand = seededRandom(dateToSeed(reportDate));

  const lines: string[] = [FINANCE_HEADER];
  const startDate = reportDate + "-01";
  const endDate = reportDate + "-28"; // simplified

  const countries = regionCode === "ZZ" ? COUNTRIES : COUNTRIES.filter(c => c.code === regionCode);

  for (const app of APPS) {
    for (const country of countries) {
      const quantity = Math.floor(rand() * 300) + 5;
      const partnerShare = (app.price * 0.7).toFixed(2);
      const extendedShare = (quantity * app.price * 0.7).toFixed(2);

      lines.push([
        startDate, endDate, "", "", app.sku, quantity,
        partnerShare, extendedShare, "USD",
        "S", app.appleId, app.developer,
        app.title, app.developer, "",
        PRODUCT_TYPE_IDS.paid_app, "", country.code,
        "", "", app.price.toFixed(2), country.currency,
      ].join("\t"));

      // Some returns
      const returns = Math.floor(rand() * 10);
      if (returns > 0) {
        lines.push([
          startDate, endDate, "", "", app.sku, returns,
          partnerShare, "-" + (returns * app.price * 0.7).toFixed(2), "USD",
          "R", app.appleId, app.developer,
          app.title, app.developer, "",
          PRODUCT_TYPE_IDS.paid_app, "", country.code,
          "", "", app.price.toFixed(2), country.currency,
        ].join("\t"));
      }
    }
  }

  // Subscription revenue
  for (const sub of SUBSCRIPTIONS) {
    for (const country of countries.slice(0, 3)) {
      const quantity = Math.floor(rand() * 500) + 20;
      const partnerShare = (sub.price * 0.7).toFixed(2);
      const extendedShare = (quantity * sub.price * 0.7).toFixed(2);

      lines.push([
        startDate, endDate, "", "", sub.sku, quantity,
        partnerShare, extendedShare, "USD",
        "S", "", "Example Dev LLC",
        sub.title, "Example Dev LLC", "",
        PRODUCT_TYPE_IDS.auto_renewable_sub, "", country.code,
        "", "", sub.price.toFixed(2), country.currency,
      ].join("\t"));
    }
  }

  const tsv = lines.join("\n");
  return gzipSync(Buffer.from(tsv, "utf-8"));
}
