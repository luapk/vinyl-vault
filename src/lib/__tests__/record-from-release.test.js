import { describe, it, expect } from 'vitest';
import { recordFromRelease } from '../../hooks/useCollection.js';

describe('recordFromRelease', () => {
  it('keeps the Discogs id from a scan (id) and from a Discogs collection import (discogsId)', () => {
    expect(recordFromRelease({ id: 123, title: 'x' }, []).discogsId).toBe('123');
    // The collection import sends discogsId, not id; reading only `id` saved
    // 697 records with no release id, and so no tracklist or BPM, ever.
    expect(recordFromRelease({ discogsId: '1615558', title: 'x', source: 'discogs_import' }, []).discogsId).toBe('1615558');
    expect(recordFromRelease({ title: 'draft' }, []).discogsId).toBe(null);
  });
});
