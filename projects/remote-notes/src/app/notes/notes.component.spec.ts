import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { NotesComponent } from './notes.component';
import { Note } from './notes.service';

describe('NotesComponent (Edit Note)', () => {
  let fixture: ComponentFixture<NotesComponent>;
  let host: HTMLElement;

  const initialNote: Note = {
    id: '11111111-1111-4111-8111-111111111111',
    content: 'Initial note content',
    created_at: '2026-11-30T10:00:00.000Z',
  };

  beforeEach(async () => {
    window.localStorage.clear();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([initialNote]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await TestBed.configureTestingModule({
      imports: [NotesComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(NotesComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function openEditor(): HTMLTextAreaElement {
    const editBtn = host.querySelector('.btn-edit') as HTMLButtonElement;
    expect(editBtn).toBeTruthy();
    editBtn.click();
    fixture.detectChanges();

    const textarea = host.querySelector('.edit-textarea') as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();
    return textarea;
  }

  function setTextareaValue(textarea: HTMLTextAreaElement, value: string): void {
    textarea.value = value;
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('opens inline edit mode with existing content and disables Save when unchanged or empty', () => {
    const textarea = openEditor();
    expect(textarea.value).toBe(initialNote.content);

    const saveBtn = host.querySelector('.btn-save') as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);

    setTextareaValue(textarea, '   ');
    expect(saveBtn.disabled).toBe(true);

    setTextareaValue(textarea, 'Edited note content');
    expect(saveBtn.disabled).toBe(false);
  });

  it('cancels inline editing on Cancel click and Escape key', () => {
    const textarea = openEditor();
    setTextareaValue(textarea, 'Temporary edit');

    const cancelBtn = host.querySelector('.btn-cancel') as HTMLButtonElement;
    cancelBtn.click();
    fixture.detectChanges();

    expect(host.querySelector('.edit-textarea')).toBeNull();
    expect(host.querySelector('.note-text')?.textContent).toBe(initialNote.content);

    const textarea2 = openEditor();
    setTextareaValue(textarea2, 'Another temporary edit');
    textarea2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(host.querySelector('.edit-textarea')).toBeNull();
    expect(host.querySelector('.note-text')?.textContent).toBe(initialNote.content);
  });

  it('shows saving state, updates note on PATCH success, and shows success banner', async () => {
    const updatedNote: Note = {
      ...initialNote,
      content: 'Saved via Ctrl+Enter',
    };

    let resolvePatch!: (value: Response) => void;
    const patchPromise = new Promise<Response>((resolve) => {
      resolvePatch = resolve;
    });
    vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(patchPromise);

    const textarea = openEditor();
    setTextareaValue(textarea, updatedNote.content);

    textarea.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }),
    );
    fixture.detectChanges();

    const saveBtn = host.querySelector('.btn-save') as HTMLButtonElement;
    expect(saveBtn.textContent?.trim()).toBe('Saving...');
    expect(saveBtn.disabled).toBe(true);
    expect(textarea.disabled).toBe(true);

    resolvePatch(
      new Response(JSON.stringify(updatedNote), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(host.querySelector('.edit-textarea')).toBeNull();
    expect(host.querySelector('.note-text')?.textContent).toBe(updatedNote.content);
    expect(host.querySelector('.success-text')?.textContent).toBe('Note updated.');
  });

  it('preserves edited content and shows error banner if PATCH fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Server error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const textarea = openEditor();
    setTextareaValue(textarea, 'Unsaved edit content');

    const saveBtn = host.querySelector('.btn-save') as HTMLButtonElement;
    saveBtn.click();

    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const activeTextarea = host.querySelector('.edit-textarea') as HTMLTextAreaElement;
    expect(activeTextarea).toBeTruthy();
    expect(activeTextarea.value).toBe('Unsaved edit content');
    expect(host.querySelector('.error-text')?.textContent).toBe('Server error');
  });
});
