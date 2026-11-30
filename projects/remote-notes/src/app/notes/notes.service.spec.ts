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
});
