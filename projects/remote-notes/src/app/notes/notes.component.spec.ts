import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { NotesComponent } from './notes.component';
import { Note, NotesService } from './notes.service';

describe('NotesComponent (Edit Note)', () => {
  let fixture: ComponentFixture<NotesComponent>;
  let host: HTMLElement;

  const initialNote: Note = {
    id: '11111111-1111-4111-8111-111111111111',
    content: 'Initial note content',
    created_at: new Date(2026, 11, 12, 14, 12).toISOString(),
    updated_at: null,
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
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const textarea = openEditor();
    setTextareaValue(textarea, 'Temporary edit');

    const cancelBtn = host.querySelector('.btn-cancel') as HTMLButtonElement;
    cancelBtn.click();
    fixture.detectChanges();

    expect(confirm).toHaveBeenCalledTimes(1);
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
      updated_at: new Date(2026, 11, 19, 18, 45).toISOString(),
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
    const times = Array.from(host.querySelectorAll<HTMLTimeElement>('.note-meta time'));
    expect(times.map(time => [time.textContent.trim(), time.dateTime])).toEqual([
      ['Created 12 Dec, 14:12', initialNote.created_at],
      ['Edited 19 Dec, 18:45', updatedNote.updated_at],
    ]);
    expect(host.querySelector('.note-meta [aria-hidden="true"]')?.textContent).toBe('·');
    expect(host.querySelector('.note-meta details')).toBeNull();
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
  it('shows the creation date for an unedited note and exits a clean editor without prompting', () => {
    const metadata = host.querySelector('.note-meta');
    expect(metadata?.textContent?.trim()).toBe('Created 12 Dec, 14:12');
    expect(metadata?.querySelector('time')?.dateTime).toBe(initialNote.created_at);
    const confirm = vi.spyOn(window, 'confirm');
    openEditor();
    host.querySelector<HTMLButtonElement>('.edit-form .btn-cancel')!.click();
    fixture.detectChanges();
    expect(confirm).not.toHaveBeenCalled();
    expect(host.querySelector('.edit-textarea')).toBeNull();
  });

  async function loadTwoNotes(): Promise<void> {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json([
      initialNote,
      { id: 'second', content: 'Second note', created_at: '2025-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z' },
    ]));
    await TestBed.inject(NotesService).load();
    fixture.detectChanges();
  }

  it('retains a dirty draft when switching is declined, then switches on confirmation', async () => {
    await loadTwoNotes();
    const draft = openEditor();
    setTextareaValue(draft, 'Keep this draft');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const other = host.querySelector<HTMLButtonElement>('.btn-edit')!;
    other.click();
    fixture.detectChanges();
    expect(draft.value).toBe('Keep this draft');
    expect(host.querySelector('.edit-textarea')).toBe(draft);
    other.click();
    fixture.detectChanges();
    expect(host.querySelector<HTMLTextAreaElement>('.edit-textarea')?.value).toBe('Second note');
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('filters and sorts independently of the workspace count', async () => {
    await loadTwoNotes();
    const contents = () => Array.from(host.querySelectorAll('.note-text'), el => el.textContent);
    const select = host.querySelector('select')!;
    expect(contents()).toEqual([initialNote.content, 'Second note']);
    for (const mode of ['oldest', 'updated']) {
      select.value = mode;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(contents()).toEqual(['Second note', initialNote.content]);
    }
    const input = host.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = ' INITIAL ';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(contents()).toEqual([initialNote.content]);
    expect(host.querySelector('.counter-pill')?.textContent?.trim()).toBe('2 notes');
  });

  it('restores focus after Cancel or native Escape cancellation and deletes only once on confirmation', async () => {
    const trigger = host.querySelector<HTMLButtonElement>('.note-actions .btn-delete')!;
    const dialog = host.querySelector('dialog')!;
    // jsdom exposes the dialog element but does not implement its modal methods.
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
    trigger.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    dialog.querySelector<HTMLButtonElement>('.btn-cancel')!.click();
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(trigger);
    trigger.click();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(trigger);
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 204 }));
    trigger.click();
    const confirm = dialog.querySelector<HTMLButtonElement>('.btn-delete')!;
    confirm.click();
    confirm.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(host.querySelector('input[type=search]'));
    expect(host.querySelector('.note-item')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.mocked(fetch).mock.lastCall?.[1]?.method).toBe('DELETE');
    await fixture.whenStable();
  });
});
