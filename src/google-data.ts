import { seededRandom, dateToSeed } from "./data.js";

export const GOOGLE_APPS = [
  { packageName: "com.example.weatherapp", title: "WeatherNow Pro", developer: "Example Dev LLC" },
  { packageName: "com.example.fitnesstrack", title: "FitnessTrack+", developer: "Example Dev LLC" },
  { packageName: "com.example.notesapp", title: "QuickNotes", developer: "Example Dev LLC" },
];

export const GOOGLE_SUBSCRIPTIONS = [
  {
    productId: "premium_monthly",
    packageName: "com.example.weatherapp",
    basePlans: [
      { basePlanId: "monthly-plan", state: "ACTIVE", autoRenewing: true, billingPeriod: "P1M", prices: [{ regionCode: "US", priceMicros: "3990000", currencyCode: "USD" }] },
      { basePlanId: "annual-plan", state: "ACTIVE", autoRenewing: true, billingPeriod: "P1Y", prices: [{ regionCode: "US", priceMicros: "29990000", currencyCode: "USD" }] },
    ],
  },
  {
    productId: "pro_monthly",
    packageName: "com.example.fitnesstrack",
    basePlans: [
      { basePlanId: "monthly-plan", state: "ACTIVE", autoRenewing: true, billingPeriod: "P1M", prices: [{ regionCode: "US", priceMicros: "7990000", currencyCode: "USD" }] },
    ],
  },
];

export const GOOGLE_IAP = [
  { sku: "premium_unlock", packageName: "com.example.weatherapp", title: "Premium Unlock", price: "4990000", currency: "USD", purchaseType: "managedUser" },
  { sku: "coin_pack_100", packageName: "com.example.fitnesstrack", title: "100 Coins", price: "990000", currency: "USD", purchaseType: "managedUser" },
  { sku: "remove_ads", packageName: "com.example.notesapp", title: "Remove Ads", price: "2990000", currency: "USD", purchaseType: "managedUser" },
];

export const SUB_STATES = [
  "SUBSCRIPTION_STATE_ACTIVE",
  "SUBSCRIPTION_STATE_CANCELED",
  "SUBSCRIPTION_STATE_EXPIRED",
  "SUBSCRIPTION_STATE_PAUSED",
  "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
  "SUBSCRIPTION_STATE_PENDING",
  "SUBSCRIPTION_STATE_ON_HOLD",
  "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED",
] as const;

export const COUNTRIES_GOOGLE = ["US", "GB", "DE", "JP", "BR", "IN", "KR", "AU"];

// Generate a mock order ID
export function mockOrderId(seed: number): string {
  const rand = seededRandom(seed);
  const prefix = "GPA";
  const nums = Array.from({ length: 16 }, () => Math.floor(rand() * 10)).join("");
  return `${prefix}.${nums.slice(0, 4)}-${nums.slice(4, 8)}-${nums.slice(8, 12)}-${nums.slice(12)}`;
}

// Generate a mock purchase token
export function mockPurchaseToken(seed: number): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const rand = seededRandom(seed);
  return Array.from({ length: 40 }, () => chars[Math.floor(rand() * chars.length)]).join("");
}

// ─── Review Mock Data ────────────────────────────────────

const REVIEW_AUTHORS = [
  "Alex M.", "Jamie K.", "Priya S.", "Marcus W.", "Lena T.",
  "Carlos R.", "Yuki H.", "Sarah B.", "David L.", "Fatima A.",
  "Chris P.", "Nina G.", "Ryan O.", "Mei C.", "Tom F.",
];

const REVIEW_TEXTS: Record<number, string[]> = {
  1: ["Terrible app, crashes constantly.", "Waste of money. Uninstalled.", "Doesn't work at all. 0 stars if I could."],
  2: ["Needs a lot of improvement.", "Too many bugs. Fix the login issue.", "UI is confusing and slow."],
  3: ["Decent app but nothing special.", "Works okay most of the time.", "Average. Some features are nice."],
  4: ["Really good app! Minor issues.", "Love the features, just fix the occasional lag.", "Great value for money."],
  5: ["Best app in its category!", "Absolutely love it. Use it every day.", "Perfect! Exactly what I needed."],
};

const DEVICES = ["samsung/SM-S911B", "google/Pixel 8", "samsung/SM-A546B", "google/Pixel 7a", "xiaomi/23053RN02A", "OnePlus/CPH2449"];

export function generateMockReviews(packageName: string, count: number = 20): any[] {
  const seed = dateToSeed(packageName + "-reviews");
  const rand = seededRandom(seed);

  return Array.from({ length: count }, (_, i) => {
    const stars = Math.floor(rand() * 5) + 1;
    const texts = REVIEW_TEXTS[stars];
    const author = REVIEW_AUTHORS[Math.floor(rand() * REVIEW_AUTHORS.length)];
    const text = texts[Math.floor(rand() * texts.length)];
    const device = DEVICES[Math.floor(rand() * DEVICES.length)];
    const daysAgo = Math.floor(rand() * 90);
    const timestamp = Math.floor((Date.now() - daysAgo * 86400000) / 1000);

    const review: any = {
      reviewId: `gp_${packageName.replace(/\./g, "_")}_${String(i).padStart(4, "0")}`,
      authorName: author,
      comments: [
        {
          userComment: {
            text,
            lastModified: { seconds: String(timestamp), nanos: 0 },
            starRating: stars,
            reviewerLanguage: "en",
            device,
            androidOsVersion: Math.floor(rand() * 5) + 29,
            appVersionCode: Math.floor(rand() * 10) + 100,
            appVersionName: `${Math.floor(rand() * 3) + 1}.${Math.floor(rand() * 10)}.${Math.floor(rand() * 5)}`,
            thumbsUpCount: Math.floor(rand() * 50),
            thumbsDownCount: Math.floor(rand() * 10),
            originalText: text,
            deviceMetadata: {
              productName: device.split("/")[1] || "Unknown",
              manufacturer: device.split("/")[0] || "Unknown",
              deviceClass: "PHONE",
              screenWidthPx: 1080,
              screenHeightPx: 2400,
              nativePlatform: "arm64-v8a",
              screenDensityDpi: 420,
              glEsVersion: 196610,
              cpuModel: "Snapdragon 8 Gen 2",
              cpuMake: "Qualcomm",
              ramMb: 8192,
            },
          },
        },
      ],
    };

    // 30% chance of having a developer reply
    if (rand() < 0.3) {
      review.comments.push({
        developerComment: {
          text: stars <= 2
            ? "We're sorry about the issues you're experiencing. Please contact support so we can help."
            : "Thank you for your kind review! We're glad you enjoy the app.",
          lastModified: { seconds: String(timestamp + 86400), nanos: 0 },
        },
      });
    }

    return review;
  });
}

const TRACK_NAMES = ["production", "beta", "alpha", "qa"];
const RELEASE_STATUSES = ["completed", "inProgress", "draft", "halted"];

export function generateMockTracks(packageName: string): any[] {
  const seed = dateToSeed(packageName + "-tracks");
  const rand = seededRandom(seed);

  return TRACK_NAMES.map((track, ti) => {
    const releaseCount = track === "production" ? 1 : Math.floor(rand() * 2) + 1;
    const releases = Array.from({ length: releaseCount }, (_, ri) => {
      const major = Math.floor(rand() * 3) + 1;
      const minor = Math.floor(rand() * 10);
      const patch = Math.floor(rand() * 5);
      const versionCode = String(100 + major * 10 + minor);
      const status = track === "production" ? "completed" : RELEASE_STATUSES[Math.floor(rand() * RELEASE_STATUSES.length)];

      return {
        name: `${major}.${minor}.${patch}`,
        versionCodes: [versionCode],
        releaseNotes: [{ language: "en-US", text: `Release ${major}.${minor}.${patch} - Bug fixes and improvements` }],
        status,
        ...(status === "inProgress" ? { userFraction: parseFloat((rand() * 0.5 + 0.1).toFixed(2)) } : {}),
        countryTargeting: { countries: ["US", "GB", "DE", "JP", "BR"], includeRestOfWorld: true },
        inAppUpdatePriority: Math.floor(rand() * 6), // 0-5
      };
    });

    return { track, releases };
  });
}

// Sales report CSV columns (matches official Google Play Console docs)
// 27 columns: Order Number through Sales Channel
export function generateGoogleSalesCSV(yearMonth: string): string {
  const rand = seededRandom(dateToSeed(yearMonth));
  const lines: string[] = [];

  lines.push("Order Number,Order Charged Date,Order Charged Timestamp,Financial Status,Device Model,Product Title,Package ID,Product Type,SKU ID,Currency of Sale,Item Price,Taxes Collected,Charged Amount,City of Buyer,State of Buyer,Postcode of Buyer,Country of Buyer,Base Plan or Purchase Option ID,Offer ID,Group ID,First USD 1M Eligible,Promotion ID,Coupon Value,Discount Rate,Featured Products ID,Price Experiment ID,Sales Channel");

  const [year, month] = yearMonth.split("-");
  const daysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
  const statuses = ["Charged", "Charged", "Charged", "Charged", "Refund"]; // 80% charged
  const devices = ["samsung/a]", "google/pixel8", "samsung/s24", "google/pixel7a", "xiaomi/redmi"];
  const cities = ["New York", "London", "Berlin", "Tokyo", "São Paulo", "Mumbai", "Seoul", "Sydney"];
  const salesChannels = ["In-app", "In-app", "In-app", "Play store", ""];

  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${year}-${month}-${String(day).padStart(2, "0")}`;
    const ordersPerDay = Math.floor(rand() * 30) + 5;

    for (let i = 0; i < ordersPerDay; i++) {
      const app = GOOGLE_APPS[Math.floor(rand() * GOOGLE_APPS.length)];
      const isSub = rand() > 0.5;
      const country = COUNTRIES_GOOGLE[Math.floor(rand() * COUNTRIES_GOOGLE.length)];
      const status = statuses[Math.floor(rand() * statuses.length)];
      const device = devices[Math.floor(rand() * devices.length)];
      const city = cities[Math.floor(rand() * cities.length)];
      const salesChannel = salesChannels[Math.floor(rand() * salesChannels.length)];

      let productTitle: string, skuId: string, productType: string, price: string, basePlanId: string;
      if (isSub) {
        const sub = GOOGLE_SUBSCRIPTIONS[Math.floor(rand() * GOOGLE_SUBSCRIPTIONS.length)];
        productTitle = `${app.title} Premium`;
        skuId = sub.productId;
        productType = "Subscription";
        price = (Math.floor(rand() * 3) * 3.99 + 3.99).toFixed(2);
        basePlanId = sub.basePlans[0]?.basePlanId || "";
      } else {
        const iap = GOOGLE_IAP[Math.floor(rand() * GOOGLE_IAP.length)];
        productTitle = iap.title;
        skuId = iap.sku;
        productType = "One-time product";
        price = (parseInt(iap.price) / 1000000).toFixed(2);
        basePlanId = "";
      }

      const tax = (parseFloat(price) * 0.1).toFixed(2);
      const charged = status === "Refund" ? `-${price}` : price;
      const orderId = mockOrderId(dateToSeed(date) + i);
      // Order Charged Timestamp = UNIX seconds
      const timestamp = Math.floor(new Date(`${date}T${String(Math.floor(rand() * 24)).padStart(2, "0")}:${String(Math.floor(rand() * 60)).padStart(2, "0")}:00Z`).getTime() / 1000);

      // cols: Order Number, Order Charged Date, Order Charged Timestamp, Financial Status,
      //       Device Model, Product Title, Package ID, Product Type, SKU ID, Currency of Sale,
      //       Item Price, Taxes Collected, Charged Amount, City of Buyer, State of Buyer,
      //       Postcode of Buyer, Country of Buyer, Base Plan or Purchase Option ID, Offer ID,
      //       Group ID, First USD 1M Eligible, Promotion ID, Coupon Value, Discount Rate,
      //       Featured Products ID, Price Experiment ID, Sales Channel
      // 27 columns (indices 0-26): 9 empty placeholders between basePlanId(17) and salesChannel(26)
      lines.push(`${orderId},${date},${timestamp},${status},${device},${productTitle},${app.packageName},${productType},${skuId},USD,${price},${tax},${charged},${city},,00000,${country},${basePlanId},,,,,,,,,${salesChannel}`);
    }
  }

  return lines.join("\n");
}

// Earnings report CSV (matches official Google Play Console docs)
// 27 columns: Description through Sales Channel
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function generateGoogleEarningsCSV(yearMonth: string): string {
  const rand = seededRandom(dateToSeed(yearMonth + "-earnings"));
  const lines: string[] = [];

  lines.push("Description,Transaction Date,Transaction Time,Tax Type,Transaction Type,Refund Type,Product Title,Package ID,Product Type,SKU ID,Hardware,Buyer Country,Buyer State,Buyer Postcode,Buyer Currency,Amount (Buyer Currency),Currency Conversion Rate,Merchant Currency,Amount (Merchant Currency),Base Plan or Purchase Option ID,Offer ID,Group ID,First USD 1M Eligible,Service Fee %,Fee Description,Promotion ID,Sales Channel");

  const [year, month] = yearMonth.split("-");
  const daysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
  const txTypes = ["Charge", "Charge", "Charge", "Google fee", "Tax"];
  const devices = ["mako", "pixel8", "s24", "pixel7a", "redmi"];

  for (let day = 1; day <= Math.min(daysInMonth, 28); day++) {
    // Official format: "MMM DD, YYYY" (e.g. "Nov 30, 2016")
    const monthName = MONTH_NAMES[parseInt(month) - 1];
    const date = `${monthName} ${String(day).padStart(2, "0")}, ${year}`;
    const txPerDay = Math.floor(rand() * 20) + 3;

    for (let i = 0; i < txPerDay; i++) {
      const app = GOOGLE_APPS[Math.floor(rand() * GOOGLE_APPS.length)];
      const isSub = rand() > 0.5;
      const country = COUNTRIES_GOOGLE[Math.floor(rand() * COUNTRIES_GOOGLE.length)];
      const txType = txTypes[Math.floor(rand() * txTypes.length)];
      const device = devices[Math.floor(rand() * devices.length)];

      let productTitle: string, skuId: string;
      if (isSub) {
        const sub = GOOGLE_SUBSCRIPTIONS[Math.floor(rand() * GOOGLE_SUBSCRIPTIONS.length)];
        productTitle = `${app.title} Premium`;
        skuId = sub.productId;
      } else {
        const iap = GOOGLE_IAP[Math.floor(rand() * GOOGLE_IAP.length)];
        productTitle = iap.title;
        skuId = iap.sku;
      }

      let amount: number;
      let serviceFee = "";
      let feeDescription = "";
      let taxType = "";
      if (txType === "Charge") {
        amount = parseFloat((rand() * 10 + 0.99).toFixed(2));
      } else if (txType === "Google fee") {
        amount = -parseFloat((rand() * 3 + 0.3).toFixed(2));
        serviceFee = isSub ? "15" : "30";
        feeDescription = isSub ? "SUBSCRIPTIONS" : "";
      } else {
        amount = -parseFloat((rand() * 1 + 0.1).toFixed(2));
        taxType = "Third-party tax";
      }

      const hour = Math.floor(rand() * 12) + 1;
      const min = Math.floor(rand() * 60);
      const ampm = rand() > 0.5 ? "PM" : "AM";
      const time = `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}:00 ${ampm} PST`;
      const orderId = mockOrderId(dateToSeed(`${year}-${month}-${String(day).padStart(2, "0")}`) + i);
      const conversionRate = "1.000000"; // USD to USD

      // cols: Description, Transaction Date, Transaction Time, Tax Type,
      //       Transaction Type, Refund Type, Product Title, Package ID,
      //       Product Type, SKU ID, Hardware, Buyer Country, Buyer State,
      //       Buyer Postcode, Buyer Currency, Amount (Buyer Currency),
      //       Currency Conversion Rate, Merchant Currency, Amount (Merchant Currency),
      //       Base Plan or Purchase Option ID, Offer ID, Group ID,
      //       First USD 1M Eligible, Service Fee %, Fee Description,
      //       Promotion ID, Sales Channel
      // Quote the date field because "MMM DD, YYYY" contains a comma
      lines.push(`${orderId},"${date}",${time},${taxType},${txType},,${productTitle},${app.packageName},${isSub ? "Subscription" : "One-time product"},${skuId},${device},${country},,,USD,${amount.toFixed(2)},${conversionRate},USD,${amount.toFixed(2)},,,,,${serviceFee},${feeDescription},,`);
    }
  }

  return lines.join("\n");
}
