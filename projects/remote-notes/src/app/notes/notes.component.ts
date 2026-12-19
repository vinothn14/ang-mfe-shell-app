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
  protected readonly success = this.notesService.success;
  protected readonly saving = this.notesService.saving;
  protected readonly updatingId = this.notesService.updatingId;

  protected readonly draftNote = signal('');
  protected readonly searchQuery = signal('');
  protected readonly sortOrder = signal<'newest' | 'oldest' | 'updated'>('newest');
  protected readonly deleteTarget = signal<Note | null>(null);
  private deleteTrigger?: HTMLButtonElement;
  protected readonly editingNoteId = signal<string | null>(null);
  protected readonly editContent = signal('');

  protected readonly draftLength = computed(() => this.draftNote().length);
  protected readonly editLength = computed(() => this.editContent().length);
  protected readonly isUpdating = computed(() => this.updatingId() !== null);
  protected readonly canSubmit = computed(() => {
    const trimmedLength = this.draftNote().trim().length;
    return trimmedLength >= 1 && trimmedLength <= this.maxNoteLength && !this.saving();
  });

  protected readonly canSaveEdit = computed(() => {
    const editingId = this.editingNoteId();
    if (!editingId || this.updatingId() === editingId) {
      return false;
    }

    const original = this.notes().find((note) => note.id === editingId);
    if (!original) {
      return false;
    }

    const trimmed = this.editContent().trim();
    return (
      trimmed.length >= 1 &&
      trimmed.length <= this.maxNoteLength &&
      trimmed !== original.content.trim()
    );
  });

  protected readonly filteredNotes = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const items = this.notes();
    const order = this.sortOrder();
    const matches = items.filter((note) => note.content.toLowerCase().includes(query));
    const timestamp = (note: Note) => Date.parse(
      order === 'updated' ? note.updated_at ?? note.created_at : note.created_at,
    );
    return matches.sort((a, b) => order === 'oldest'
      ? timestamp(a) - timestamp(b)
      : timestamp(b) - timestamp(a));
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

  protected onSortChange(value: string): void {
    if (value === 'newest' || value === 'oldest' || value === 'updated') {
      this.sortOrder.set(value);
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

  protected startEdit(note: Note): void {
    if (note.pending || this.isUpdating() || !this.mayDiscardEdit()) {
      return;
    }

    this.editingNoteId.set(note.id);
    this.editContent.set(note.content);

    if (typeof document !== 'undefined') {
      setTimeout(() => {
        const el = document.getElementById(`edit-note-${note.id}`);
        if (el instanceof HTMLTextAreaElement) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      });
    }
  }

  private mayDiscardEdit(): boolean {
    const original = this.notes().find((note) => note.id === this.editingNoteId());
    return !original || this.editContent().trim() === original.content.trim()
      || window.confirm('Discard your unsaved changes?');
  }

  protected cancelEdit(): void {
    if (this.isUpdating() || !this.mayDiscardEdit()) {
      return;
    }

    this.editingNoteId.set(null);
    this.editContent.set('');
  }

  protected onEditInput(event: Event): void {
    const textarea = event.target as HTMLTextAreaElement;
    this.editContent.set(textarea.value);
  }

  protected onEditKeydown(event: KeyboardEvent, note: Note): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (this.canSaveEdit()) {
        void this.saveEdit(note);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelEdit();
    }
  }

  protected async saveEdit(note: Note): Promise<void> {
    if (!this.canSaveEdit() || this.editingNoteId() !== note.id) {
      return;
    }

    const ok = await this.notesService.update(note.id, this.editContent());
    if (ok) {
      this.editingNoteId.set(null);
      this.editContent.set('');
    }
  }

  protected dismissSuccess(): void {
    this.notesService.clearSuccess();
  }

  protected requestDelete(note: Note, dialog: HTMLDialogElement, trigger: HTMLButtonElement): void {
    if (note.pending || this.isUpdating() || this.deleteTarget()) return;
    this.deleteTrigger = trigger;
    this.deleteTarget.set(note);
    dialog.showModal();
  }

  protected closeDelete(dialog: HTMLDialogElement, focusFallback: HTMLElement, confirmed = false): void {
    const note = this.deleteTarget();
    if (!note) return;
    this.deleteTarget.set(null);
    dialog.close();
    if (confirmed) {
      void this.notesService.remove(note.id);
      focusFallback.focus();
    } else {
      this.deleteTrigger?.focus();
    }
    this.deleteTrigger = undefined;
  }

  protected retryLoad(): void {
    void this.notesService.retry();
  }

  protected formatTimestamp(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return date.toLocaleString('en-GB', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
