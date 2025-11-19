type AnalyticsEvent = {
  type: string;
  properties?: Record<string, any>;
  timestamp: number;
};

function resolveAnalyticsEndpoint(): string {
  // Prefer Vite env (runtime) via import.meta, but avoid hard dependency for Jest
  try {
    // eslint-disable-next-line no-eval
    const viteEnv = eval('typeof import.meta !== "undefined" ? import.meta.env : undefined');
    if (viteEnv?.VITE_ANALYTICS_URL) {
      return viteEnv.VITE_ANALYTICS_URL as string;
    }
  } catch {
    // ignore - Not running in Vite context
  }

  // Fallback to process.env for Jest/Node environments
  if (typeof process !== 'undefined' && process.env?.VITE_ANALYTICS_URL) {
    return process.env.VITE_ANALYTICS_URL as string;
  }

  return '/api/v1/analytics/events';
}

class AnalyticsService {
  private queue: AnalyticsEvent[] = [];
  private isFlushing = false;
  private flushIntervalId?: number;
  private endpoint = resolveAnalyticsEndpoint();

  constructor() {
    // Restore queue
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem('analytics_queue');
        if (raw) this.queue = JSON.parse(raw) || [];
      }
    } catch (_) {}

    // Auto flush every 15s
    if (typeof window !== 'undefined') {
      this.flushIntervalId = window.setInterval(() => this.flush(), 15000);
      window.addEventListener('online', () => this.flush());
    }

  }

  track(type: string, properties?: Record<string, any>) {
    const evt: AnalyticsEvent = { type, properties, timestamp: Date.now() };
    this.queue.push(evt);
    this.persist();
    // Opportunistic flush
    if (navigator.onLine && this.queue.length >= 10) this.flush();
  }

  async flush() {
    if (
      this.isFlushing ||
      this.queue.length === 0 ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      return;
    }
    this.isFlushing = true;

    const batch = this.queue.slice(0, 50);

    try {
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: batch })
      });

      if (res.ok) {
        this.queue = this.queue.slice(batch.length);
        this.persist();
      }
    } catch (_) {
      // keep events in queue
    } finally {
      this.isFlushing = false;
    }
  }

  private persist() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('analytics_queue', JSON.stringify(this.queue));
      }
    } catch (_) {}
  }
}

export const analyticsService = new AnalyticsService();
export type { AnalyticsEvent };
