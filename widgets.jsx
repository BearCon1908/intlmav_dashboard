// Dashboard widgets
const { useState, useEffect, useMemo, useRef } = React;

// ── Helpers ─────────────────────────────────────────────────────

const pad = (n) => String(n).padStart(2, "0");

const greet = (h) => {
  if (h < 5) return "Still up";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Good night";
};

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December"
];
const DOWS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

// Stable today reference (for "today" highlight); separate from selected
function useToday() {
  return useMemo(() => {
    const d = new Date();
    d.setHours(0,0,0,0);
    return d;
  }, []);
}

function useNow() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// ── Greeting ────────────────────────────────────────────────────

function Greeting({ name, city, weather, commuteMin }) {
  const now = useNow();
  const hi = greet(now.getHours());
  const dateStr = now.toLocaleDateString(undefined, {
    weekday: "long", month: "long", day: "numeric"
  });
  const cond = weather?.cond || "lovely";
  const temp = weather?.temp ?? "—";
  const feels = weather?.feels ?? "—";

  return (
    <section className="cell feature span-greeting greeting" data-screen-label="Greeting">
      <div className="cell-label">
        <span>Today · {dateStr}</span>
        <span className="badge">Live</span>
      </div>
      <h1>
        {hi}, <em>{name.split(" ")[0]}.</em><br/>
        It's a {String(cond).toLowerCase()} day in {city.split(",")[0]}.
      </h1>
      <div className="meta">
        <span><b>{temp}°F</b> &nbsp;feels like {feels}°</span>
        <span><b>3</b> events · <b>5</b> tasks · <b>{commuteMin ?? 49} min</b> commute</span>
        <span>Sunset <b>8:14 PM</b></span>
      </div>
    </section>
  );
}

// ── Clock ───────────────────────────────────────────────────────

// Get hours/minutes for an arbitrary IANA timezone
function tzParts(date, timeZone) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  // Intl can return "24" for midnight in some locales — normalize.
  return { h: h === "24" ? "00" : h, m };
}

function Clock() {
  const now = useNow();
  const local = tzParts(now, "America/Chicago");
  const baghdad = tzParts(now, "Asia/Baghdad");
  const gmt = tzParts(now, "Etc/GMT");

  return (
    <section className="cell span-clock clock" data-screen-label="Clock">
      <div className="cell-label">
        <span>Local time</span>
        <span>CDT · 24h</span>
      </div>
      <div className="time">
        <span>{local.h}:{local.m}</span>
        <span className="sec">:{pad(now.getSeconds())}</span>
      </div>
      <div className="zones">
        <div className="zone">
          <span className="zone-label">Baghdad</span>
          <span className="zone-time">{baghdad.h}:{baghdad.m}</span>
        </div>
        <div className="zone">
          <span className="zone-label">GMT</span>
          <span className="zone-time">{gmt.h}:{gmt.m}</span>
        </div>
      </div>
    </section>
  );
}

function ordinal(n) {
  const s = ["th","st","nd","rd"];
  const v = n % 100;
  return n + (s[(v-20)%10] || s[v] || s[0]);
}

// ── Weather ─────────────────────────────────────────────────────

// Fallback shown before the first /api/weather response lands (or if it errors).
const WEATHER_FALLBACK = {
  current: { temp: 74, feels: 76, cond: "Partly sunny", high: 78, low: 61, wind: "9 mph S", uv: 6 },
  hourly: [
    { h: "1p", t: 71, p: 0.6 }, { h: "2p", t: 73, p: 0.7 }, { h: "3p", t: 74, p: 0.78 },
    { h: "4p", t: 73, p: 0.72 }, { h: "5p", t: 70, p: 0.6 }, { h: "6p", t: 67, p: 0.5 },
  ],
  daily: [
    { day: "Mon", cond: "☀", hi: 81, lo: 63 },
    { day: "Tue", cond: "⛅", hi: 76, lo: 59 },
    { day: "Wed", cond: "⛈", hi: 68, lo: 54 },
  ],
  aqi: { value: 42, tag: "Good" },
  pollen: { value: 7.4, max: 12, label: "High", type: "grass", tag: "warn" },
};

function Weather({ data, updatedAt, live }) {
  const w = data || WEATHER_FALLBACK;
  const cur = w.current;
  const aqiTag = w.aqi ? (w.aqi.tag === "Good" || w.aqi.tag === "Moderate" ? "good" : "warn") : null;

  return (
    <section className="cell span-weather weather" data-screen-label="Weather">
      <div className="cell-label">
        <span>Omaha · 68104</span>
        <span>{live ? `Updated ${updatedAt}` : "Sample data"}</span>
      </div>
      <div>
        <div className="cond">{cur.cond}.</div>
        <div className="temp">{cur.temp}<sup>°F</sup></div>
      </div>
      <div className="hours">
        {w.hourly.map((h, i) => (
          <div className="hour" key={`${h.h}-${i}`}>
            <b>{h.t}°</b>
            <div className="bar" style={{ height: 6 + h.p * 28 + "px" }} />
            <span>{h.h}</span>
          </div>
        ))}
      </div>
      <div className="row">
        <span>H <b>{cur.high}°</b> · L <b>{cur.low}°</b></span>
        <span>Wind <b>{cur.wind}</b></span>
        <span>UV <b>{cur.uv}</b></span>
      </div>
      <div className="env">
        {w.aqi && (
          <div className="env-tile">
            <span className="env-k">Air quality</span>
            <span className="env-v">{w.aqi.value}<small>aqi</small></span>
            <span className={`env-tag ${aqiTag}`}>{w.aqi.tag}</span>
          </div>
        )}
        {w.pollen && (
          <div className="env-tile">
            <span className="env-k">Pollen</span>
            <span className="env-v">{w.pollen.value}<small>/{w.pollen.max}</small></span>
            <span className={`env-tag ${w.pollen.tag}`}>
              {w.pollen.label}{w.pollen.type ? ` · ${w.pollen.type}` : ""}
            </span>
          </div>
        )}
      </div>
      {w.daily?.length > 0 && (
        <div className="forecast">
          <div className="forecast-k">Next 3 days</div>
          <div className="forecast-row">
            {w.daily.map((d) => (
              <div className="fc" key={d.day}>
                <span className="fc-day">{d.day}</span>
                <span className="fc-cond">{d.cond}</span>
                <span className="fc-hi">{d.hi}°</span>
                <span className="fc-lo">{d.lo}°</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// ── Calendar ────────────────────────────────────────────────────

const EVENTS_BY_OFFSET = {
  // offset (days from today) -> events
  "-1": [
    { time: "9:00 AM", end: "10:00", title: "1:1 with Maya", tag: "work", src: "google" },
  ],
  "0": [
    { time: "9:30 AM", end: "10:15", title: "Standup — Atlas team", tag: "work", src: "google" },
    { time: "12:00 PM", end: "1:00", title: "Lunch w/ Ben at Block 16", tag: "personal", src: "ical" },
    { time: "2:00 PM", end: "3:30", title: "Q3 roadmap review", tag: "work", src: "google" },
    { time: "6:30 PM", end: "8:00", title: "Pickup soccer at Memorial", tag: "personal", src: "ical" },
  ],
  "1": [
    { time: "10:00 AM", end: "11:00", title: "Design crit", tag: "work", src: "google" },
    { time: "7:00 PM", end: "9:00", title: "Dinner — Stella's", tag: "personal", src: "ical" },
  ],
  "2": [
    { time: "11:00 AM", end: "12:00", title: "Vendor call", tag: "work", src: "google" },
  ],
  "3": [],
  "4": [
    { time: "8:00 AM", end: "9:00", title: "Long run", tag: "personal", src: "ical" },
  ],
  "5": [
    { time: "1:00 PM", end: "3:00", title: "Saturday market", tag: "personal", src: "ical" },
  ],
};

function Calendar() {
  const today = useToday();
  const [offset, setOffset] = useState(0); // days from today
  const [weekStart, setWeekStart] = useState(0); // week offset
  const [sources, setSources] = useState({ google: true, ical: true, work: false });
  const [pickerOpen, setPickerOpen] = useState(false);

  // Build a 7-day strip starting from today + weekStart*7 - day-of-week adjustment
  const days = useMemo(() => {
    const startBase = new Date(today);
    startBase.setDate(today.getDate() - today.getDay() + weekStart * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startBase);
      d.setDate(startBase.getDate() + i);
      const off = Math.round((d - today) / 86400000);
      return { date: d, off };
    });
  }, [today, weekStart]);

  const selected = useMemo(() => {
    const d = new Date(today);
    d.setDate(today.getDate() + offset);
    return d;
  }, [today, offset]);

  const allEvents = EVENTS_BY_OFFSET[String(offset)] || [];
  const events = allEvents.filter((e) => sources[e.src]);

  const monthLabel = MONTHS[selected.getMonth()];

  const SOURCES = [
    { key: "google", label: "Google Calendar", sub: "connor@gmail.com", color: "#4285f4" },
    { key: "ical", label: "iCloud · iCal", sub: "connor@icloud.com", color: "#ff7a3a" },
    { key: "work", label: "Outlook · Work", sub: "connor@company.com", color: "#0f6cbd" },
  ];
  const SRC_COLOR = Object.fromEntries(SOURCES.map((s) => [s.key, s.color]));
  const activeCount = Object.values(sources).filter(Boolean).length;

  return (
    <section className="cell span-calendar calendar" data-screen-label="Calendar">
      <div className="cell-label">
        <span>Calendar · This week</span>
        <button className="cal-sources" onClick={() => setPickerOpen((o) => !o)}>
          <span className="dots">
            {SOURCES.filter((s) => sources[s.key]).map((s) => (
              <span key={s.key} className="src-dot" style={{ background: s.color }} />
            ))}
          </span>
          <span>{activeCount} {activeCount === 1 ? "source" : "sources"}</span>
          <span className="caret">▾</span>
        </button>
      </div>
      {pickerOpen && (
        <div className="cal-picker">
          {SOURCES.map((s) => (
            <label key={s.key} className="cal-picker-row">
              <span className="src-dot" style={{ background: s.color }} />
              <span className="src-meta">
                <b>{s.label}</b>
                <i>{s.sub}</i>
              </span>
              <input
                type="checkbox"
                checked={!!sources[s.key]}
                onChange={(e) => setSources((p) => ({ ...p, [s.key]: e.target.checked }))}
              />
            </label>
          ))}
          <button className="cal-add">+ Add calendar account</button>
        </div>
      )}
      <div className="cal-header">
        <div className="cal-month">
          {monthLabel} <em>{selected.getFullYear()}</em>
        </div>
        <div className="cal-nav">
          <button onClick={() => setWeekStart((w) => w - 1)} aria-label="Previous week">‹</button>
          <button onClick={() => { setWeekStart(0); setOffset(0); }} aria-label="Today">●</button>
          <button onClick={() => setWeekStart((w) => w + 1)} aria-label="Next week">›</button>
        </div>
      </div>
      <div className="cal-week">
        {days.map((d) => {
          const isToday = d.off === 0;
          const isActive = d.off === offset;
          const evCount = (EVENTS_BY_OFFSET[String(d.off)] || []).length;
          return (
            <button
              key={d.date.toISOString()}
              className={`cal-day${isToday ? " today" : ""}${isActive && !isToday ? " active" : ""}`}
              onClick={() => setOffset(d.off)}
            >
              <span className="dow">{DOWS[d.date.getDay()]}</span>
              <span className="num">{d.date.getDate()}</span>
              <span className="pips">
                {Array.from({ length: Math.min(evCount, 4) }, (_, i) => (
                  <span className="pip" key={i} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="agenda">
        {events.length === 0 ? (
          <div className="agenda-empty">Nothing on the books — go for a walk.</div>
        ) : (
          events.map((e, i) => (
            <div className="event" key={i}>
              <div className="time">
                <b>{e.time}</b>
                <span>until {e.end}</span>
              </div>
              <div className="title">
                <span className="event-src" style={{ background: SRC_COLOR[e.src] }} />
                {e.title}
              </div>
              <div className={`tag ${e.tag}`}>{e.tag}</div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

// ── To-do ───────────────────────────────────────────────────────

const STORAGE_KEY = "dashboard-todos-v1";

const SEED_TODOS = [
  { id: 1, label: "Send the Q3 deck to Priya", done: false, pri: "hi" },
  { id: 2, label: "Pick up dry cleaning on 50th", done: false, pri: "" },
  { id: 3, label: "Call Mom — happy birthday", done: false, pri: "hi" },
  { id: 4, label: "Renew library books", done: true, pri: "" },
  { id: 5, label: "Sketch out weekend trip route", done: false, pri: "" },
];

function Todo() {
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return SEED_TODOS;
  });
  const [draft, setDraft] = useState("");

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch {}
  }, [items]);

  const done = items.filter((i) => i.done).length;
  const pct = items.length ? (done / items.length) * 100 : 0;

  const toggle = (id) =>
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));

  const add = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setItems((xs) => [
      ...xs,
      { id: Date.now(), label: draft.trim(), done: false, pri: "" },
    ]);
    setDraft("");
  };

  return (
    <section className="cell span-todo todo" data-screen-label="Todo">
      <div className="cell-label">
        <span>To-do · Today</span>
        <span>{done}/{items.length}</span>
      </div>
      <h2>Things to <em>do</em></h2>
      <div className="progress">{Math.round(pct)}% complete</div>
      <div className="bar-track"><div className="bar-fill" style={{ width: pct + "%" }} /></div>
      <ul>
        {items.map((it) => (
          <li key={it.id} className={it.done ? "done" : ""} onClick={() => toggle(it.id)}>
            <span className="check">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M2 6.5 L5 9 L10 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </span>
            <span className="label">{it.label}</span>
            {it.pri === "hi" && <span className="pri hi">Priority</span>}
          </li>
        ))}
      </ul>
      <form onSubmit={add}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="add a thing…"
        />
        <button type="submit" className="add" aria-label="Add">+</button>
      </form>
    </section>
  );
}

// ── Music ───────────────────────────────────────────────────────

function Music() {
  const [playing, setPlaying] = useState(true);
  return (
    <section className="cell span-music music" data-screen-label="Music">
      <div className="cell-label">
        <span>Now playing · Spotify</span>
        <span>{playing ? "▶" : "❚❚"}</span>
      </div>
      <div className="now">
        <div className="art" />
        <div className="track">
          <div className="title">Heliotrope</div>
          <div className="artist">— Sundara &amp; the Field</div>
        </div>
      </div>
      <div className="scrubber">
        <div className="track-line" />
        <div className="times">
          <span>1:14</span>
          <span>−2:08</span>
        </div>
      </div>
      <div className="controls">
        <button aria-label="Previous">⏮</button>
        <button className="play" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying((p) => !p)}>
          {playing ? "❚❚" : "▶"}
        </button>
        <button aria-label="Next">⏭</button>
      </div>
    </section>
  );
}

// ── Commute ─────────────────────────────────────────────────────

function Commute({ data, from, to }) {
  const dur = data?.durationMin ?? 49;
  const delta = data?.deltaMin ?? -4;
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  const deltaText = delta === 0
    ? <b>on time</b>
    : <><b>{sign}{Math.abs(delta)} min</b> vs. typical</>;

  return (
    <section className="cell span-commute commute" data-screen-label="Commute">
      <div className="cell-label">
        <span>Drive · Lincoln</span>
        <span>I-80 W</span>
      </div>
      <div>
        <div className="duration">{dur}<span className="unit">min</span></div>
        <div className="vs-typical">{deltaText}</div>
      </div>
      <div className="route">
        <div className="stop"><span className="dot" /><span><b>{from || "1617 N 53rd St"}</b> · Omaha</span></div>
        <div className="line" />
        <div className="stop end"><span className="dot" /><span><b>{to || "1111 N 14th St"}</b> · Lincoln</span></div>
      </div>
    </section>
  );
}

// ── News ────────────────────────────────────────────────────────

const STORIES = [
  {
    src: "Reuters",
    time: "22m ago",
    head: "Iraq launches $17B Development Road project linking Basra port to Türkiye",
    blurb: "The rail-and-highway corridor aims to reroute Asia–Europe trade through southern Iraq, with Baghdad pitching the route as a regional alternative to existing canal traffic.",
    feature: true,
  },
  {
    src: "Times Higher Ed",
    time: "1h ago",
    head: "International student enrollment rebounds across U.S. flagships, led by India and Vietnam",
  },
  {
    src: "Al Jazeera",
    time: "2h ago",
    head: "Baghdad reopens restored Mutanabbi Street book market after summer renovations",
  },
  {
    src: "AP News",
    time: "3h ago",
    head: "Fed holds rates steady, signals one cut likely before year end",
  },
  {
    src: "The PIE News",
    time: "4h ago",
    head: "UNESCO report: cross-border degree mobility hits record 7.1M students worldwide",
  },
  {
    src: "Omaha World-Herald",
    time: "5h ago",
    head: "Streetcar construction enters final downtown phase",
  },
];

function News({ stories }) {
  const list = stories && stories.length ? stories : STORIES;
  return (
    <section className="cell span-news news" data-screen-label="News">
      <div className="cell-label">
        <span>News · For you</span>
        <span>Refresh ↻</span>
      </div>
      <h2>The <em>headlines</em></h2>
      <div className="news-grid">
        {list.map((s, i) => (
          <article key={i} className={`story${s.feature ? " feature" : ""}`}>
            <div className="src"><span>{s.src}</span><span>{s.time}</span></div>
            <div className="head">{s.head}</div>
            {s.blurb && <div className="blurb">{s.blurb}</div>}
          </article>
        ))}
      </div>
    </section>
  );
}

Object.assign(window, { Greeting, Clock, Weather, Calendar, Todo, Music, Commute, News });
