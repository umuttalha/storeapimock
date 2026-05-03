// Fake app catalog — used to generate realistic reports
export const APPS = [
  { appleId: "1234567890", sku: "com.example.weatherapp", title: "WeatherNow Pro", developer: "Example Dev LLC", category: "Weather", price: 4.99 },
  { appleId: "1234567891", sku: "com.example.fitnesstrack", title: "FitnessTrack+", developer: "Example Dev LLC", category: "Health & Fitness", price: 9.99 },
  { appleId: "1234567892", sku: "com.example.notesapp", title: "QuickNotes", developer: "Example Dev LLC", category: "Productivity", price: 2.99 },
];

export const SUBSCRIPTIONS = [
  { sku: "com.example.weatherapp.premium", title: "WeatherNow Premium", parentSku: "com.example.weatherapp", price: 3.99, period: "1 Month" },
  { sku: "com.example.weatherapp.annual", title: "WeatherNow Annual", parentSku: "com.example.weatherapp", price: 29.99, period: "1 Year" },
  { sku: "com.example.fitnesstrack.monthly", title: "FitnessTrack Monthly", parentSku: "com.example.fitnesstrack", price: 7.99, period: "1 Month" },
  { sku: "com.example.fitnesstrack.annual", title: "FitnessTrack Annual", parentSku: "com.example.fitnesstrack", price: 59.99, period: "1 Year" },
];

export const COUNTRIES = [
  { code: "US", currency: "USD", name: "United States" },
  { code: "GB", currency: "GBP", name: "United Kingdom" },
  { code: "DE", currency: "EUR", name: "Germany" },
  { code: "JP", currency: "JPY", name: "Japan" },
  { code: "AU", currency: "AUD", name: "Australia" },
  { code: "CA", currency: "CAD", name: "Canada" },
  { code: "FR", currency: "EUR", name: "France" },
  { code: "BR", currency: "BRL", name: "Brazil" },
];

export const DEVICES = ["iPhone", "iPad", "Desktop", "iPod"];

export const PRODUCT_TYPE_IDS: Record<string, string> = {
  "paid_app": "1",
  "free_app": "1F",
  "update": "7",
  "iap": "IA1",
  "auto_renewable_sub": "1A",
  "free_sub": "1AF",
};

// Deterministic pseudo-random from seed
export function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

// Generate a date string YYYY-MM-DD
export function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Date to seed number
export function dateToSeed(dateStr: string): number {
  return dateStr.split("-").join("").split("").reduce((a, c) => a * 31 + c.charCodeAt(0), 0);
}
