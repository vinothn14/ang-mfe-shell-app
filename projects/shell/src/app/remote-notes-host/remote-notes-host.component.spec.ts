import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { loadRemoteModule } from '@angular-architects/native-federation';
import { vi } from 'vitest';
import { RemoteNotesHostComponent } from './remote-notes-host.component';

vi.mock('@angular-architects/native-federation', () => ({
  loadRemoteModule: vi.fn(),
}));

@Component({ template: 'Mounted Notes' })
class MockNotesComponent {}

describe('RemoteNotesHostComponent telemetry', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(loadRemoteModule).mockReset();
  });

  it('reports only the successful mount after a failed load and retry', async () => {
    const post = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline'));
    vi.mocked(loadRemoteModule)
      .mockRejectedValueOnce(new Error('Remote unavailable'))
      .mockResolvedValueOnce({ NotesComponent: MockNotesComponent });

    const fixture = TestBed.createComponent(RemoteNotesHostComponent);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('[role="alert"]')).toBeTruthy();
    expect(post).not.toHaveBeenCalled();

    host.querySelector('button')!.click();
    await fixture.whenStable();
    expect(loadRemoteModule).toHaveBeenCalledWith('remote-notes', './Component');
    expect(host.textContent).toContain('Mounted Notes');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(post).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(post.mock.calls[0][1]?.body))).toMatchObject({
      event_type: 'mfe_load',
      path: 'remote-notes',
    });
  });
});
