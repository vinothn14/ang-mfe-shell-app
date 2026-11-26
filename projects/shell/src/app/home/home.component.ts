import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent {
  protected readonly isLocal = signal(
    window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
  );

  protected readonly manifestFile = computed(() =>
    this.isLocal()
      ? '/federation.manifest.json'
      : '/federation.manifest.prod.json'
  );

  protected readonly remoteManifestUrl = computed(() =>
    this.isLocal()
      ? 'http://localhost:4201/remoteEntry.json'
      : 'https://ang-mfe-shell-app-remote-notes.vercel.app/remoteEntry.json'
  );
}
