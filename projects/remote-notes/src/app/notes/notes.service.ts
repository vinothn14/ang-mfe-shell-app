import { Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

export interface Note {
  id: string;
  content: string;
  created_at: string;
  updated_at?: string | null;
  pending?: boolean;
}

const WORKSPACE_STORAGE_KEY = 'notes_workspace_id';
const MAX_NOTE_LENGTH = 500;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable({
  providedIn: 'root',
})
export class NotesService {
  private readonly apiUrl = environment.notesApiUrl;
  private readonly _notes = signal<Note[]>([]);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _success = signal<string | null>(null);
  private readonly _saving = signal(false);
  private readonly _updatingId = signal<string | null>(null);
  private readonly deletingIds = new Set<string>();
  private successTimer: ReturnType<typeof setTimeout> | null = null;

  readonly notes = this._notes.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly success = this._success.asReadonly();
  readonly saving = this._saving.asReadonly();
  readonly updatingId = this._updatingId.asReadonly();
  readonly workspaceId = this.resolveWorkspaceId();

  async load(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    this.clearSuccess();

    try {
      const response = await fetch(this.apiUrl, {
        method: 'GET',
        headers: {
          'x-workspace-id': this.workspaceId,
        },
      });

      if (!response.ok) {
        throw new Error(await this.extractErrorMessage(response, 'Failed to load notes.'));
      }

      const data = (await response.json()) as Note[];
      this._notes.set(Array.isArray(data) ? data : []);
    } catch (err) {
      this._error.set(this.toReadableError(err, 'Failed to load notes.'));
    } finally {
      this._loading.set(false);
    }
  }

  async add(content: string): Promise<boolean> {
    const trimmed = content.trim();
    if (trimmed.length < 1 || trimmed.length > MAX_NOTE_LENGTH) {
      this._error.set(`Note must be between 1 and ${MAX_NOTE_LENGTH} characters.`);
      return false;
    }

    this._error.set(null);
    this.clearSuccess();
    this._saving.set(true);

    const tempId = `tmp-${this.createUuid()}`;
    const optimisticNote: Note = {
      id: tempId,
      content: trimmed,
      created_at: new Date().toISOString(),
      updated_at: null,
      pending: true,
    };

    this._notes.update((items) => [optimisticNote, ...items]);

    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-workspace-id': this.workspaceId,
        },
        body: JSON.stringify({ content: trimmed }),
      });

      if (!response.ok) {
        throw new Error(await this.extractErrorMessage(response, 'Failed to save note.'));
      }

      const created = (await response.json()) as Note;
      this._notes.update((items) =>
        items.map((item) => (item.id === tempId ? created : item)),
      );
      return true;
    } catch (err) {
      this._notes.update((items) => items.filter((item) => item.id !== tempId));
      this._error.set(this.toReadableError(err, 'Failed to save note.'));
      return false;
    } finally {
      this._saving.set(false);
    }
  }

  async remove(id: string): Promise<void> {
    if (id.startsWith('tmp-') || this.deletingIds.has(id) || this._updatingId() === id) {
      return;
    }

    const current = this._notes();
    const originalIndex = current.findIndex((item) => item.id === id);
    if (originalIndex === -1) {
      return;
    }

    this.deletingIds.add(id);
    const target = current[originalIndex];
    this._error.set(null);
    this.clearSuccess();
    this._notes.update((items) => items.filter((item) => item.id !== id));

    try {
      const response = await fetch(`${this.apiUrl}?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          'x-workspace-id': this.workspaceId,
        },
      });

      if (!response.ok) {
        throw new Error(await this.extractErrorMessage(response, 'Failed to delete note.'));
      }
    } catch (err) {
      this._notes.update((items) => {
        if (items.some((item) => item.id === target.id)) {
          return items;
        }
        const restored = [...items];
        const insertAt = Math.min(originalIndex, restored.length);
        restored.splice(insertAt, 0, target);
        return restored;
      });
      this._error.set(this.toReadableError(err, 'Failed to delete note.'));
    } finally {
      this.deletingIds.delete(id);
    }
  }

  async update(id: string, content: string): Promise<boolean> {
    if (id.startsWith('tmp-') || this.deletingIds.has(id) || this._updatingId() !== null) {
      return false;
    }

    const trimmed = content.trim();
    if (trimmed.length < 1 || trimmed.length > MAX_NOTE_LENGTH) {
      this._error.set(`Note must be between 1 and ${MAX_NOTE_LENGTH} characters.`);
      return false;
    }

    const existing = this._notes().find((item) => item.id === id);
    if (!existing || trimmed === existing.content.trim()) {
      return false;
    }

    this._error.set(null);
    this.clearSuccess();
    this._updatingId.set(id);

    try {
      const response = await fetch(`${this.apiUrl}?id=${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-workspace-id': this.workspaceId,
        },
        body: JSON.stringify({ content: trimmed }),
      });

      if (!response.ok) {
        throw new Error(await this.extractErrorMessage(response, 'Failed to update note.'));
      }

      const updated = (await response.json()) as Note;
      this._notes.update((items) =>
        items.map((item) => (item.id === id ? updated : item)),
      );
      this.showSuccess('Note updated.');
      return true;
    } catch (err) {
      this._error.set(this.toReadableError(err, 'Failed to update note.'));
      return false;
    } finally {
      this._updatingId.set(null);
    }
  }

  clearSuccess(): void {
    if (this.successTimer !== null) {
      clearTimeout(this.successTimer);
      this.successTimer = null;
    }
    this._success.set(null);
  }

  retry(): Promise<void> {
    return this.load();
  }

  private showSuccess(message: string): void {
    this.clearSuccess();
    this._success.set(message);
    this.successTimer = setTimeout(() => {
      this._success.set(null);
      this.successTimer = null;
    }, 3500);
  }

  private resolveWorkspaceId(): string {
    if (typeof window !== 'undefined') {
      try {
        const existing = window.localStorage?.getItem(WORKSPACE_STORAGE_KEY);
        if (existing && UUID_RE.test(existing)) {
          return existing;
        }
      } catch {
        // Ignore storage errors (private mode, blocked storage, etc.)
      }
    }

    const generated = this.createUuid();

    if (typeof window !== 'undefined') {
      try {
        window.localStorage?.setItem(WORKSPACE_STORAGE_KEY, generated);
      } catch {
        // Fall back to in-memory workspace id
      }
    }

    return generated;
  }

  private createUuid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }

    // RFC 4122 v4 fallback when crypto.randomUUID is unavailable
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0;
      const v = ch === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  private async extractErrorMessage(response: Response, fallback: string): Promise<string> {
    let serverMessage: string | undefined;
    try {
      const body = (await response.json()) as { error?: unknown };
      if (typeof body?.error === 'string' && body.error.trim()) {
        serverMessage = body.error.trim();
      }
    } catch {
      // Response body was not JSON
    }

    if (response.status === 409) {
      return serverMessage ?? 'Note limit reached (max 50). Delete one first.';
    }

    if (response.status === 429) {
      return serverMessage
        ? `${serverMessage}. Please wait a moment and try again.`
        : 'Too many requests. Please wait a moment and try again.';
    }

    return serverMessage ?? `${fallback} (${response.status})`;
  }

  private toReadableError(err: unknown, fallback: string): string {
    if (err instanceof Error && err.message) {
      return err.message;
    }
    return fallback;
  }
}
