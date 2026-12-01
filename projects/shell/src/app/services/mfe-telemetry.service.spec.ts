import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { environment } from '../../environments/environment';
import { MfeTelemetryService } from './mfe-telemetry.service';

describe('MfeTelemetryService', () => {
  let service: MfeTelemetryService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MfeTelemetryService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('posts mfe_load telemetry payload with keepalive', () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));

    service.reportMfeLoad({
      path: 'remote-notes',
      totalMs: 142,
      moduleLoadMs: 134,
      mountMs: 8,
      remoteEntryMs: 38,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(environment.telemetryApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'event',
        event_type: 'mfe_load',
        path: 'remote-notes',
        referrer: 'total:142ms|entry:38ms|mount:8ms',
      }),
      keepalive: true,
    });
  });

  it('omits entry timing when remoteEntryMs is null', () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));

    service.reportMfeLoad({
      path: 'remote-notes',
      totalMs: 95,
      moduleLoadMs: 90,
      mountMs: 5,
      remoteEntryMs: null,
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      environment.telemetryApiUrl,
      expect.objectContaining({
        body: JSON.stringify({
          kind: 'event',
          event_type: 'mfe_load',
          path: 'remote-notes',
          referrer: 'total:95ms|mount:5ms',
        }),
      }),
    );
  });

  it('does not throw if fetch throws or rejects', () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('Network failure');
    });

    expect(() =>
      service.reportMfeLoad({
        path: 'remote-notes',
        totalMs: 50,
        moduleLoadMs: 45,
        mountMs: 5,
        remoteEntryMs: null,
      }),
    ).not.toThrow();
  });
});
