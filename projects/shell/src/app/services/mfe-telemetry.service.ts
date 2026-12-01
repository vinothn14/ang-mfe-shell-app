import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

export interface MfeLoadMetrics {
  path: string;
  totalMs: number;
  moduleLoadMs: number;
  mountMs: number;
  remoteEntryMs: number | null;
}

export interface MfeTelemetryPayload {
  kind: 'event';
  event_type: 'mfe_load';
  path: string;
  referrer: string;
}

@Injectable({ providedIn: 'root' })
export class MfeTelemetryService {
  reportMfeLoad(metrics: MfeLoadMetrics): void {
    const endpoint = environment.telemetryApiUrl;
    if (!endpoint || typeof fetch !== 'function') {
      return;
    }

    const parts = [
      `total:${metrics.totalMs}ms`,
      metrics.remoteEntryMs !== null ? `entry:${metrics.remoteEntryMs}ms` : null,
      `mount:${metrics.mountMs}ms`,
    ].filter((part): part is string => part !== null);

    const payload: MfeTelemetryPayload = {
      kind: 'event',
      event_type: 'mfe_load',
      path: metrics.path,
      referrer: parts.join('|'),
    };

    try {
      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {
        // Telemetry must never break or disrupt the UI.
      });
    } catch {
      // Telemetry must never break or disrupt the UI.
    }
  }
}
