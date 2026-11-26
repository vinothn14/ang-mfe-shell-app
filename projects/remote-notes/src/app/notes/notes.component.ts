import { Component, computed, signal } from '@angular/core';

@Component({
  selector: 'app-notes',
  templateUrl: './notes.component.html',
  styleUrl: './notes.component.scss',
})
export class NotesComponent {
  protected readonly notes = signal<string[]>([]);
  protected readonly draftNote = signal('');
  protected readonly noteCount = computed(() => this.notes().length);

  protected onDraftInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.draftNote.set(input.value);
  }

  protected addNote(): void {
    const text = this.draftNote().trim();
    if (!text) {
      return;
    }

    this.notes.update((items) => [...items, text]);
    this.draftNote.set('');
  }

  protected deleteNote(index: number): void {
    this.notes.update((items) => items.filter((_, i) => i !== index));
  }
}
