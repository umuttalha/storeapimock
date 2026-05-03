import { seededRandom, dateToSeed, APPS } from "./data.js";

// In-memory store for analytics report requests (async flow)
interface ReportRequest {
  id: string;
  appId: string;
  accessType: string;
  status: "PENDING" | "COMPLETE";
  createdAt: string;
  reports: Report[];
}

interface Report {
  id: string;
  category: string;
  name: string;
}

const reportRequests = new Map<string, ReportRequest>();
let requestCounter = 0;

export function createReportRequest(appId: string, accessType: string): ReportRequest {
  requestCounter++;
  const id = `rr-${requestCounter}-${Date.now()}`;

  const reports: Report[] = [
    { id: `${id}-downloads`, category: "COMMERCE", name: "App Downloads" },
    { id: `${id}-sales`, category: "COMMERCE", name: "App Store Purchases" },
    { id: `${id}-usage`, category: "APP_USAGE", name: "App Sessions" },
    { id: `${id}-crashes`, category: "PERFORMANCE", name: "App Crashes Expanded" },
    { id: `${id}-engagement`, category: "APP_STORE_ENGAGEMENT", name: "App Store Discovery and Engagement" },
    { id: `${id}-frameworks`, category: "FRAMEWORK_USAGE", name: "PhotoPicker Usage" },
  ];

  const request: ReportRequest = {
    id,
    appId,
    accessType,
    status: "COMPLETE", // Mock: always complete immediately
    createdAt: new Date().toISOString(),
    reports,
  };

  reportRequests.set(id, request);
  return request;
}

export function getReportRequest(id: string): ReportRequest | undefined {
  return reportRequests.get(id);
}

export function formatReportRequestJsonApi(req: ReportRequest) {
  return {
    data: {
      type: "analyticsReportRequests",
      id: req.id,
      attributes: {
        accessType: req.accessType,
        stoppedDueToInactivity: false,
      },
      relationships: {
        reports: {
          links: {
            related: `/v1/analyticsReportRequests/${req.id}/reports`,
          },
        },
      },
      links: {
        self: `/v1/analyticsReportRequests/${req.id}`,
      },
    },
  };
}

export function formatReportsListJsonApi(req: ReportRequest) {
  return {
    data: req.reports.map((r) => ({
      type: "analyticsReports",
      id: r.id,
      attributes: {
        category: r.category,
        name: r.name,
      },
      relationships: {
        instances: {
          links: {
            related: `/v1/analyticsReports/${r.id}/instances`,
          },
        },
      },
    })),
  };
}

// Generate CSV data for an analytics report
export function generateAnalyticsCSV(reportId: string): string {
  const rand = seededRandom(dateToSeed(reportId));
  const lines: string[] = [];

  // Real analytics segments return TSV (tab-separated values)
  const T = "\t";
  if (reportId.includes("downloads")) {
    lines.push(`Date${T}App Name${T}App Apple ID${T}Source Type${T}Device${T}Downloads${T}First Time Downloads${T}Redownloads`);
    for (let day = 1; day <= 30; day++) {
      const date = `2026-03-${String(day).padStart(2, "0")}`;
      for (const app of APPS) {
        const downloads = Math.floor(rand() * 500) + 10;
        const firstTime = Math.floor(downloads * (0.4 + rand() * 0.3));
        lines.push(`${date}${T}${app.title}${T}${app.appleId}${T}App Store Search${T}iPhone${T}${downloads}${T}${firstTime}${T}${downloads - firstTime}`);
      }
    }
  } else if (reportId.includes("sales")) {
    lines.push(`Date${T}App Name${T}App Apple ID${T}Product Type${T}Units${T}Proceeds${T}Proceeds Currency`);
    for (let day = 1; day <= 30; day++) {
      const date = `2026-03-${String(day).padStart(2, "0")}`;
      for (const app of APPS) {
        const units = Math.floor(rand() * 200) + 5;
        const proceeds = (units * app.price * 0.7).toFixed(2);
        lines.push(`${date}${T}${app.title}${T}${app.appleId}${T}App${T}${units}${T}${proceeds}${T}USD`);
      }
    }
  } else if (reportId.includes("usage")) {
    lines.push(`Date${T}App Name${T}App Apple ID${T}Sessions${T}Active Devices${T}Active Last 30 Days`);
    for (let day = 1; day <= 30; day++) {
      const date = `2026-03-${String(day).padStart(2, "0")}`;
      for (const app of APPS) {
        const sessions = Math.floor(rand() * 5000) + 100;
        const devices = Math.floor(sessions * (0.3 + rand() * 0.2));
        const active30 = Math.floor(devices * 2.5);
        lines.push(`${date}${T}${app.title}${T}${app.appleId}${T}${sessions}${T}${devices}${T}${active30}`);
      }
    }
  } else if (reportId.includes("crashes")) {
    lines.push(`Date${T}App Name${T}App Apple ID${T}App Version${T}Device${T}Crashes${T}Unique Devices`);
    for (let day = 1; day <= 30; day++) {
      const date = `2026-03-${String(day).padStart(2, "0")}`;
      for (const app of APPS) {
        const crashes = Math.floor(rand() * 20);
        const uniqueDevices = Math.floor(crashes * (0.5 + rand() * 0.5));
        lines.push(`${date}${T}${app.title}${T}${app.appleId}${T}1.0${T}iPhone${T}${crashes}${T}${uniqueDevices}`);
      }
    }
  }

  return lines.join("\n");
}
