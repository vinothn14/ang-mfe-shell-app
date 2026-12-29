import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { environment } from '../../environments/environment';
import { MfeTelemetryService } from './mfe-telemetry.service';

describe('MfeTelemetryService', () => {
  let service: MfeTelemetryService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('posts mfe_load telemetry payload with keepalive', () => {
    service = TestBed.inject(MfeTelemetryService);
    const fetchSpy = globalThis.fetch;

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
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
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
    service = TestBed.inject(MfeTelemetryService);
    const fetchSpy = globalThis.fetch;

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

  const metrics = {
    path: 'remote-notes',
    totalMs: 50,
    moduleLoadMs: 45,
    mountMs: 5,
    remoteEntryMs: null,
  } as const;

  it('skips server rendering and prerendering even when fetch exists', () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    TestBed.inject(MfeTelemetryService).reportMfeLoad(metrics);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('isolates synchronous and asynchronous network failures', () => {
    service = TestBed.inject(MfeTelemetryService);
    vi.mocked(globalThis.fetch)
      .mockImplementationOnce(() => {
        throw new Error('Network failure');
      })
      .mockRejectedValueOnce(new Error('Offline'));

    expect(() => service.reportMfeLoad(metrics)).not.toThrow();
    expect(() => service.reportMfeLoad(metrics)).not.toThrow();
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });
});
