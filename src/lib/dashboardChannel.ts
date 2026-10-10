/**
 * Shared BroadcastChannel for dashboard refresh signals.
 *
 * The kiosk publishes a 'scan_complete' message after every successful
 * check-in or check-out. Dashboard pages subscribe and immediately
 * re-fetch instead of waiting for the next poll interval.
 *
 * BroadcastChannel works across same-origin tabs/windows in the same
 * browser. For cross-device scenarios the 10s polling interval is the
 * reliable fallback.
 */

export const DASHBOARD_CHANNEL = 'kumon_dashboard';

export type DashboardMessage = { type: 'scan_complete' };

/** Publish a scan_complete event to all same-origin dashboard tabs. */
export function notifyDashboard(): void {
  try {
    const ch = new BroadcastChannel(DASHBOARD_CHANNEL);
    ch.postMessage({ type: 'scan_complete' } satisfies DashboardMessage);
    ch.close();
  } catch {
    // BroadcastChannel not available (SSR or very old browser) — ignore
  }
}

/** Subscribe to dashboard refresh events. Returns a cleanup function. */
export function subscribeDashboard(onRefresh: () => void): () => void {
  try {
    const ch = new BroadcastChannel(DASHBOARD_CHANNEL);
    ch.onmessage = (e: MessageEvent<DashboardMessage>) => {
      if (e.data?.type === 'scan_complete') onRefresh();
    };
    return () => ch.close();
  } catch {
    return () => {};
  }
}
