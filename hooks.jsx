// Live-data hooks for dashboard widgets.
//
// Configure the proxy origin by setting window.DASHBOARD_API_BASE in index.html
// before this script loads. Defaults to same-origin (relative URLs), which works
// when the Worker is mounted under the page's own domain.

const API_BASE =
  (typeof window !== "undefined" && window.DASHBOARD_API_BASE) || "";

function useFetchLoop(url, intervalMs) {
  const [state, setState] = React.useState({ data: null, loading: true, error: null });

  React.useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const ctrl = new AbortController();

    const run = async () => {
      try {
        const r = await fetch(url, { signal: ctrl.signal });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        if (!cancelled) setState({ data, loading: false, error: null });
      } catch (err) {
        if (cancelled || err.name === "AbortError") return;
        setState((s) => ({ data: s.data, loading: false, error: err.message }));
      }
    };

    run();
    const id = setInterval(run, intervalMs);
    return () => {
      cancelled = true;
      ctrl.abort();
      clearInterval(id);
    };
  }, [url, intervalMs]);

  return state;
}

function useWeather(lat, lon) {
  const url =
    lat != null && lon != null
      ? `${API_BASE}/api/weather?lat=${lat}&lon=${lon}`
      : null;
  return useFetchLoop(url, 10 * 60 * 1000);
}

function useNews(topics) {
  const q = topics ? `?topics=${encodeURIComponent(topics)}` : "";
  return useFetchLoop(`${API_BASE}/api/news${q}`, 5 * 60 * 1000);
}

function useCommute(from, to) {
  const url =
    from && to
      ? `${API_BASE}/api/commute?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      : null;
  return useFetchLoop(url, 60 * 1000);
}

Object.assign(window, { useWeather, useNews, useCommute });
