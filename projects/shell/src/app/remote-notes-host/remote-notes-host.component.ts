import {
  Component,
  OnInit,
  ViewContainerRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { loadRemoteModule } from '@angular-architects/native-federation';

@Component({
  selector: 'app-remote-notes-host',
  templateUrl: './remote-notes-host.component.html',
  styleUrl: './remote-notes-host.component.scss',
})
export class RemoteNotesHostComponent implements OnInit {
  private readonly fallbackContainer = inject(ViewContainerRef);
  private readonly outlet = viewChild('remoteOutlet', {
    read: ViewContainerRef,
  });

  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    void this.loadRemote();
  }

  protected async loadRemote(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);

    const container = this.outlet() ?? this.fallbackContainer;
    container.clear();

    try {
      const module = await loadRemoteModule('remote-notes', './Component');
      const Component = module.NotesComponent ?? module.default;

      if (!Component) {
        throw new Error('Remote module did not export NotesComponent.');
      }

      container.createComponent(Component);
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : 'Unable to reach remote-notes.';
      this.errorMessage.set(detail);
    } finally {
      this.loading.set(false);
    }
  }
}
