import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Note, NotesService } from './notes.service';

@Component({
  selector: 'app-notes',
  templateUrl: './notes.component.html',
  styleUrl: './notes.component.scss',
})
export class NotesComponent implements OnInit {
  private readonly notesService = inject(NotesService);

  protected readonly maxNoteLength = 500;
  protected readonly notes = this.notesService.notes;
  protected readonly loading = this.notesService.loading;
  protected readonly error = this.notesService.error;
  protected readonly saving = this.notesService.saving;

  protected readonly draftNote = signal('');
  protected readonly searchQuery = signal('');

  protected readonly draftLength = computed(() => this.draftNote().length);
  protected readonly canSubmit = computed(() => {
    const trimmedLength = this.draftNote().trim().length;
    return trimmedLength >= 1 && trimmedLength <= this.maxNoteLength && !this.saving();
  });

  protected readonly filteredNotes = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const items = this.notes();
    if (!query) {
      return items;
    }
    return items.filter((note) => note.content.toLowerCase().includes(query));
  });

  protected readonly noteCount = computed(() => this.notes().length);

  ngOnInit(): void {
    void this.notesService.load();
  }

  protected onDraftInput(event: Event): void {
    const textarea = event.target as HTMLTextAreaElement;
    this.draftNote.set(textarea.value);
  }

  protected onDraftKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (this.canSubmit()) {
        void this.addNote();
      }
    }
  }

  protected onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchQuery.set(input.value);
  }

  protected async addNote(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }

    const previousDraft = this.draftNote();
    this.draftNote.set('');
    const ok = await this.notesService.add(previousDraft);
    if (!ok && !this.draftNote()) {
      this.draftNote.set(previousDraft);
    }
  }

  protected deleteNote(note: Note): void {
    if (note.pending) {
      return;
    }
    void this.notesService.remove(note.id);
  }

  protected retryLoad(): void {
    void this.notesService.retry();
  }

  protected formatTimestamp(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}
