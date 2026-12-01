import {
  Component,
  OnInit,
  ViewContainerRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { loadRemoteModule } from '@angular-architects/native-federation';
import {
  MfeLoadMetrics,
  MfeTelemetryService,
} from '../services/mfe-telemetry.service';

@Component({
  selector: 'app-remote-notes-host',
  templateUrl: './remote-notes-host.component.html',
  styleUrl: './remote-notes-host.component.scss',
})
export class RemoteNotesHostComponent implements OnInit {
  private readonly fallbackContainer = inject(ViewContainerRef);
  private readonly telemetry = inject(MfeTelemetryService);
  private readonly outlet = viewChild('remoteOutlet', {
    read: ViewContainerRef,
  });

  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly loadMetrics = signal<MfeLoadMetrics | null>(null);

  ngOnInit(): void {
    void this.loadRemote();
  }

  protected async loadRemote(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.loadMetrics.set(null);

    const container = this.outlet() ?? this.fallbackContainer;
    container.clear();

    try {
      const t0 = performance.now();
      const module = await loadRemoteModule('remote-notes', './Component');
      const t1 = performance.now();
      const moduleLoadMs = Math.round(t1 - t0);

      const Component = module.NotesComponent ?? module.default;

      if (!Component) {
        throw new Error('Remote module did not export NotesComponent.');
      }

      container.createComponent(Component);
      const t2 = performance.now();
      const mountMs = Math.round(t2 - t1);
      const totalMs = Math.round(t2 - t0);
      const remoteEntryMs = this.getRemoteEntryDurationMs();

      const metrics: MfeLoadMetrics = {
        path: 'remote-notes',
        totalMs,
        moduleLoadMs,
        mountMs,
        remoteEntryMs,
      };

      this.loadMetrics.set(metrics);
      this.telemetry.reportMfeLoad(metrics);
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : 'Unable to reach remote-notes.';
      this.errorMessage.set(detail);
    } finally {
      this.loading.set(false);
    }
  }

  private getRemoteEntryDurationMs(): number | null {
    if (
      typeof performance === 'undefined' ||
      typeof performance.getEntriesByType !== 'function'
    ) {
      return null;
    }

    const entries = performance
      .getEntriesByType('resource')
      .filter((entry) => entry.name.split('?')[0].endsWith('remoteEntry.json'));

    if (entries.length === 0) {
      return null;
    }

    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const remoteEntry =
      entries.find(
        (entry) =>
          entry.name.includes('remote-notes') ||
          (origin !== '' && !entry.name.startsWith(origin))
      ) ?? entries.at(-1);

    return remoteEntry ? Math.round(remoteEntry.duration) : null;
  }
}
