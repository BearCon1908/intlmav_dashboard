// Cloudflare Worker — proxy for the dashboard's external APIs.
//
// Endpoints:
//   GET /api/weather?lat=&lon=          → Open-Meteo forecast + air quality + Google Pollen
//   GET /api/news?topics=               → NewsAPI top-headlines (topics is a CSV passed as OR query)
//   GET /api/commute?from=&to=          → Google Routes computeRoutes (DRIVE, traffic-aware)
//
// Bind these as secrets:  GOOGLE_API_KEY, NEWSAPI_KEY
// Open-Meteo needs no key. Pollen requires Google Maps Platform → "Pollen API" enabled.

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,OPTIONS",
  "access-control-allow-headers": "content-type",
};

const json = (body, { status = 200, cache = 0 } = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cache
        ? `public, s-maxage=${cache}, stale-while-revalidate=${cache * 2}`
        : "no-store",
      ...CORS,
    },
  });

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    try {
      if (url.pathname === "/api/weather") return await weather(url, env);
      if (url.pathname === "/api/news")    return await news(url, env);
      if (url.pathname === "/api/commute") return await commute(url, env);
      return json({ error: "not found" }, { status: 404 });
    } catch (err) {
      return json({ error: String(err.message || err) }, { status: 502 });
    }
  },
};

// ── Weather ──────────────────────────────────────────────────────────────────
async function weather(url, env) {
  const lat = num(url.searchParams.get("lat"));
  const lon = num(url.searchParams.get("lon"));
  if (lat == null || lon == null) {
    return json({ error: "lat,lon required" }, { status: 400 });
  }

  const forecastURL =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,uv_index` +
    `&hourly=temperature_2m,precipitation_probability` +
    `&daily=temperature_2m_max,temperature_2m_min,weather_code` +
    `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=4`;
  const aqURL =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi`;
  const pollenURL = env.GOOGLE_API_KEY
    ? `https://pollen.googleapis.com/v1/forecast:lookup?key=${env.GOOGLE_API_KEY}` +
      `&location.latitude=${lat}&location.longitude=${lon}&days=1`
    : null;

  const [fc, aq, pl] = await Promise.all([
    fetch(forecastURL).then((r) => r.json()),
    fetch(aqURL).then((r) => r.json()).catch(() => null),
    pollenURL ? fetch(pollenURL).then((r) => r.json()).catch(() => null) : null,
  ]);

  const cur = fc.current;
  const daily = fc.daily;
  const hourly = fc.hourly;
  const start = Math.max(0, hourly.time.findIndex((t) => new Date(t) >= new Date(cur.time)));

  return json(
    {
      current: {
        temp: Math.round(cur.temperature_2m),
        feels: Math.round(cur.apparent_temperature),
        cond: wmoLabel(cur.weather_code),
        high: Math.round(daily.temperature_2m_max[0]),
        low: Math.round(daily.temperature_2m_min[0]),
        wind: `${Math.round(cur.wind_speed_10m)} mph ${windDir(cur.wind_direction_10m)}`,
        uv: Math.round(cur.uv_index ?? 0),
      },
      hourly: Array.from({ length: 6 }, (_, i) => {
        const idx = start + i;
        return {
          h: hourLabel(hourly.time[idx]),
          t: Math.round(hourly.temperature_2m[idx]),
          p: (hourly.precipitation_probability[idx] ?? 0) / 100,
        };
      }),
      daily: daily.time.slice(1, 4).map((d, i) => ({
        day: dayLabel(d),
        cond: wmoIcon(daily.weather_code[i + 1]),
        hi: Math.round(daily.temperature_2m_max[i + 1]),
        lo: Math.round(daily.temperature_2m_min[i + 1]),
      })),
      aqi:
        aq?.current?.us_aqi != null
          ? { value: Math.round(aq.current.us_aqi), tag: aqiTag(aq.current.us_aqi) }
          : null,
      pollen: pollenSummary(pl),
    },
    { cache: 600 }
  );
}

// ── News ─────────────────────────────────────────────────────────────────────
async function news(url, env) {
  if (!env.NEWSAPI_KEY) return json({ error: "NEWSAPI_KEY not set" }, { status: 500 });
  const topics = (url.searchParams.get("topics") || "").trim();
  const query = topics
    ? `&q=${encodeURIComponent(topics.split(",").map((t) => t.trim()).filter(Boolean).join(" OR "))}`
    : "&country=us";

  const r = await fetch(`https://newsapi.org/v2/top-headlines?pageSize=6${query}`, {
    headers: { "X-Api-Key": env.NEWSAPI_KEY },
  });
  const data = await r.json();
  if (data.status !== "ok") {
    return json({ error: data.message || "news error" }, { status: 502 });
  }

  const stories = (data.articles || []).slice(0, 6).map((a, i) => ({
    src: a.source?.name || "—",
    time: relTime(a.publishedAt),
    head: (a.title || "").replace(/ - [^-]+$/, ""),
    blurb: i === 0 ? a.description || "" : undefined,
    feature: i === 0,
  }));
  return json({ stories }, { cache: 300 });
}

// ── Commute ──────────────────────────────────────────────────────────────────
async function commute(url, env) {
  if (!env.GOOGLE_API_KEY) return json({ error: "GOOGLE_API_KEY not set" }, { status: 500 });
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (!from || !to) return json({ error: "from,to required" }, { status: 400 });

  const r = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_API_KEY,
      "X-Goog-FieldMask": "routes.duration,routes.staticDuration",
    },
    body: JSON.stringify({
      origin: { address: from },
      destination: { address: to },
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_AWARE",
    }),
  });
  const data = await r.json();
  const route = data.routes?.[0];
  if (!route) return json({ error: data.error?.message || "no route" }, { status: 502 });

  const dur = parseSecs(route.duration);
  const typ = parseSecs(route.staticDuration);
  return json(
    {
      durationMin: Math.round(dur / 60),
      typicalMin: Math.round(typ / 60),
      deltaMin: Math.round((dur - typ) / 60),
    },
    { cache: 60 }
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const num = (s) => (s == null || isNaN(+s) ? null : +s);
const parseSecs = (s) => parseInt(String(s).replace(/s$/, ""), 10);

function wmoLabel(c) {
  if (c === 0) return "Clear";
  if (c === 1) return "Mainly clear";
  if (c === 2) return "Partly sunny";
  if (c === 3) return "Cloudy";
  if (c === 45 || c === 48) return "Foggy";
  if (c >= 51 && c <= 57) return "Drizzle";
  if (c >= 61 && c <= 67) return "Rainy";
  if (c >= 71 && c <= 77) return "Snowy";
  if (c >= 80 && c <= 82) return "Showers";
  if (c >= 95) return "Thunderstorms";
  return "Mixed";
}

function wmoIcon(c) {
  if (c <= 1) return "☀";          // ☀
  if (c <= 3) return "⛅";          // ⛅
  if (c <= 48) return "🌫";   // 🌫
  if (c >= 71 && c <= 77) return "❄"; // ❄
  if (c >= 95) return "⛈";         // ⛈
  if (c >= 51) return "🌧";   // 🌧
  return "⛅";
}

function windDir(deg) {
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
}

function hourLabel(iso) {
  const h = new Date(iso).getHours();
  if (h === 0) return "12a";
  if (h < 12) return `${h}a`;
  if (h === 12) return "12p";
  return `${h - 12}p`;
}

function dayLabel(iso) {
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(iso).getDay()];
}

function aqiTag(v) {
  if (v <= 50) return "Good";
  if (v <= 100) return "Moderate";
  if (v <= 150) return "Unhealthy";
  return "Bad";
}

// Google Pollen returns 0–5 UPI per type. Rescale max to 0–12 to match the
// design's pollen tile (e.g. "7.4/12 · High · grass").
function pollenSummary(pl) {
  const day = pl?.dailyInfo?.[0];
  if (!day) return null;
  const types = day.pollenTypeInfo || [];
  let top = null;
  for (const t of types) {
    const v = t.indexInfo?.value;
    if (v == null) continue;
    if (!top || v > top.v) top = { v, name: t.displayName || t.code };
  }
  if (!top) return null;
  return {
    value: +(top.v * 2.4).toFixed(1),
    max: 12,
    label: top.v >= 4 ? "High" : top.v >= 3 ? "Moderate" : "Low",
    type: (top.name || "").toLowerCase(),
    tag: top.v >= 3 ? "warn" : "good",
  };
}

function relTime(iso) {
  if (!iso) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
