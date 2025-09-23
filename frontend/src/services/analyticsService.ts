type AnalyticsEvent = {
  type: string;
  properties?: Record<string, any>;
  timestamp: number;
};

class AnalyticsService {
  private queue: AnalyticsEvent[] = [];
  private isFlushing = false;
  private flushIntervalId?: number;
  private endpoint = ((): string => {
    try {
      // Vite runtime
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      if (typeof import.meta !== 'undefined' && (import.meta as any)?.env?.VITE_ANALYTICS_URL) {
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        return (import.meta as any).env.VITE_ANALYTICS_URL as string;
      }
    } catch (_) {}
    // Jest/node
    if (process.env.VITE_ANALYTICS_URL) return process.env.VITE_ANALYTICS_URL as string;
    return '/api/v1/analytics/events';
  })();

  constructor() {
    // Restore queue
    try {
      const raw = localStorage.getItem('analytics_queue');
      if (raw) this.queue = JSON.parse(raw) || [];
    } catch (_) {}

    // Auto flush every 15s
    this.flushIntervalId = window.setInterval(() => this.flush(), 15000);

    window.addEventListener('online', () => this.flush());
  }

  track(type: string, properties?: Record<string, any>) {
    const evt: AnalyticsEvent = { type, properties, timestamp: Date.now() };
    this.queue.push(evt);
    this.persist();
    // Opportunistic flush
    if (navigator.onLine && this.queue.length >= 10) this.flush();
  }

  async flush() {
    if (this.isFlushing || this.queue.length === 0 || !navigator.onLine) return;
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
      localStorage.setItem('analytics_queue', JSON.stringify(this.queue));
    } catch (_) {}
  }
}

export const analyticsService = new AnalyticsService();
export type { AnalyticsEvent };
