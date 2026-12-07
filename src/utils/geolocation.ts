export interface GeolocationResult {
  lang: "id" | "en";
  countryCode: string;
  countryName: string;
}

const COUNTRY_NAMES: Record<string, { id: string; en: string }> = {
  ID: { id: "Indonesia", en: "Indonesia" },
  US: { id: "Amerika Serikat", en: "United States" },
  SG: { id: "Singapura", en: "Singapore" },
  MY: { id: "Malaysia", en: "Malaysia" },
  AU: { id: "Australia", en: "Australia" },
  GB: { id: "Inggris", en: "United Kingdom" },
  JP: { id: "Jepang", en: "Japan" },
  SA: { id: "Arab Saudi", en: "Saudi Arabia" },
  AE: { id: "Uni Emirat Arab", en: "United Arab Emirates" },
};

export async function detectUserGeolocation(): Promise<GeolocationResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);

  // Strategy 1: api.country.is
  try {
    const res = await fetch("https://api.country.is", {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      clearTimeout(timeoutId);
      const country = (data.country || "").toUpperCase();
      const isIndonesia = country === "ID";
      const nameObj = COUNTRY_NAMES[country];
      const countryName = nameObj ? nameObj.id : country || "Indonesia";
      return {
        lang: isIndonesia ? "id" : "en",
        countryCode: country || (isIndonesia ? "ID" : "US"),
        countryName,
      };
    }
  } catch {
    // Continue to fallback
  }

  // Strategy 2: ipapi.co
  try {
    const fallbackRes = await fetch("https://ipapi.co/json/", {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (fallbackRes.ok) {
      const data = await fallbackRes.json();
      clearTimeout(timeoutId);
      const country = (data.country_code || "").toUpperCase();
      const isIndonesia = country === "ID";
      return {
        lang: isIndonesia ? "id" : "en",
        countryCode: country || "ID",
        countryName: data.country_name || (isIndonesia ? "Indonesia" : country),
      };
    }
  } catch {
    // Fallback below
  } finally {
    clearTimeout(timeoutId);
  }

  // Fallback Strategy 3: Browser navigator locale
  const browserLang = (typeof navigator !== "undefined" && navigator.language) || "id";
  const isId = browserLang.toLowerCase().startsWith("id");
  return {
    lang: isId ? "id" : "en",
    countryCode: isId ? "ID" : "US",
    countryName: isId ? "Indonesia" : "Global",
  };
}

export type GreetingPeriod = "morning" | "midday" | "afternoon" | "evening";

const TZ_STORAGE_KEY = "rm_ip_timezone";

function isValidTimeZone(tz: string): boolean {
  if (!tz) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getCachedIpTimeZone(): string | undefined {
  try {
    const cached = sessionStorage.getItem(TZ_STORAGE_KEY);
    if (cached && isValidTimeZone(cached)) {
      return cached;
    }
  } catch {
    // Ignore storage access errors
  }
  return undefined;
}

export async function detectUserTimezone(): Promise<string> {
  const cached = getCachedIpTimeZone();
  if (cached) return cached;

  // Strategy 1: ipwho.is (CORS-friendly, returns IANA timezone.id)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    const res = await fetch("https://ipwho.is/", {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      const tz = typeof data?.timezone?.id === "string" ? data.timezone.id : "";
      if (isValidTimeZone(tz)) {
        try {
          sessionStorage.setItem(TZ_STORAGE_KEY, tz);
        } catch {
          // Ignore storage write errors
        }
        return tz;
      }
    }
  } catch {
    // Continue to fallback
  }

  // Strategy 2: ipapi.co (returns IANA timezone string)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    const res = await fetch("https://ipapi.co/json/", {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      const tz = typeof data?.timezone === "string" ? data.timezone : "";
      if (isValidTimeZone(tz)) {
        try {
          sessionStorage.setItem(TZ_STORAGE_KEY, tz);
        } catch {
          // Ignore storage write errors
        }
        return tz;
      }
    }
  } catch {
    // Fallback to browser device timezone below
  }

  return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";
}

export function getGreetingPeriod(timeZone?: string, now: Date = new Date()): GreetingPeriod {
  let hour = now.getHours();

  if (timeZone && isValidTimeZone(timeZone)) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        hour12: false,
        timeZone,
      }).formatToParts(now);
      const hourPart = parts.find((p) => p.type === "hour")?.value;
      if (hourPart !== undefined) {
        const parsed = parseInt(hourPart, 10);
        if (!Number.isNaN(parsed)) {
          hour = parsed % 24;
        }
      }
    } catch {
      // Keep local device hour fallback
    }
  }

  if (hour >= 4 && hour < 11) return "morning";
  if (hour >= 11 && hour < 15) return "midday";
  if (hour >= 15 && hour < 18) return "afternoon";
  return "evening";
}

