import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Note, NotesService } from './notes.service';

describe('NotesService', () => {
  let service: NotesService;

  beforeEach(() => {
    window.localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(NotesService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('optimistically inserts a pending note and replaces it on POST success', async () => {
    const serverNote: Note = {
      id: '11111111-1111-4111-8111-111111111111',
      content: 'Buy milk',
      created_at: '2026-11-30T12:00:00.000Z',
    };

    let resolveFetch!: (value: Response) => void;
    const fetchPromise = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockReturnValue(fetchPromise);

    const addPromise = service.add('  Buy milk  ');

    // Optimistic state immediately visible while request is in flight
    expect(service.saving()).toBe(true);
    expect(service.notes().length).toBe(1);
    expect(service.notes()[0].id.startsWith('tmp-')).toBe(true);
    expect(service.notes()[0].pending).toBe(true);
    expect(service.notes()[0].content).toBe('Buy milk');

    resolveFetch(
      new Response(JSON.stringify(serverNote), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const ok = await addPromise;

    expect(ok).toBe(true);
    expect(service.saving()).toBe(false);
    expect(service.error()).toBeNull();
    expect(service.notes()).toEqual([serverNote]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('rolls back the optimistic note and sets error on POST failure (409)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: 'Note limit reached. Delete one first.' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const ok = await service.add('Note 51');

    expect(ok).toBe(false);
    expect(service.saving()).toBe(false);
    expect(service.notes()).toEqual([]);
    expect(service.error()).toBe('Note limit reached. Delete one first.');
  });

  it('updates a note on PATCH success, tracks updatingId, and sets success notification', async () => {
    const originalNote: Note = {
      id: '22222222-2222-4222-8222-222222222222',
      content: 'Original note',
      created_at: '2026-11-30T10:00:00.000Z',
    };
    const updatedNote: Note = {
      ...originalNote,
      content: 'Updated note',
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([originalNote]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await service.load();

    let resolvePatch!: (value: Response) => void;
    const patchPromise = new Promise<Response>((resolve) => {
      resolvePatch = resolve;
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(patchPromise);

    const updatePromise = service.update(originalNote.id, '  Updated note  ');

    expect(service.updatingId()).toBe(originalNote.id);

    resolvePatch(
      new Response(JSON.stringify(updatedNote), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const ok = await updatePromise;

    expect(ok).toBe(true);
    expect(service.updatingId()).toBeNull();
    expect(service.error()).toBeNull();
    expect(service.success()).toBe('Note updated.');
    expect(service.notes()).toEqual([updatedNote]);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining(`?id=${originalNote.id}`),
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ content: 'Updated note' }),
      }),
    );
  });

  it('rejects empty or unchanged content without calling fetch', async () => {
    const originalNote: Note = {
      id: '33333333-3333-4333-8333-333333333333',
      content: 'Existing note',
      created_at: '2026-11-30T10:00:00.000Z',
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([originalNote]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await service.load();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockClear();

    const emptyOk = await service.update(originalNote.id, '   ');
    expect(emptyOk).toBe(false);
    expect(service.error()).toBe('Note must be between 1 and 500 characters.');

    const unchangedOk = await service.update(originalNote.id, '  Existing note  ');
    expect(unchangedOk).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('preserves original note and sets error on PATCH failure', async () => {
    const originalNote: Note = {
      id: '44444444-4444-4444-8444-444444444444',
      content: 'Keep me',
      created_at: '2026-11-30T10:00:00.000Z',
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([originalNote]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await service.load();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Note not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const ok = await service.update(originalNote.id, 'New text');

    expect(ok).toBe(false);
    expect(service.updatingId()).toBeNull();
    expect(service.success()).toBeNull();
    expect(service.error()).toBe('Note not found');
    expect(service.notes()).toEqual([originalNote]);
  });
  it('restores an optimistically removed note on failure and ignores duplicate requests', async () => {
    const note = { id: 'one', content: 'Keep me', created_at: '2026-12-01', updated_at: null };
    const requests = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json([note]))
      .mockResolvedValueOnce(Response.json({ error: 'Delete failed' }, { status: 500 }));
    await service.load();
    const deletion = service.remove(note.id);
    expect(service.notes()).toEqual([]);
    await service.remove(note.id);
    await deletion;
    expect(requests).toHaveBeenCalledTimes(2);
    expect(service.notes()).toEqual([note]);
    expect(service.error()).toBe('Delete failed');
  });
});
