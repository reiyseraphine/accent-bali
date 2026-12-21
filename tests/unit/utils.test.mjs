import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, isUuid, slugify } from '../../src/lib/utils.ts';

describe('slugify', () => {
  it('mengubah judul menjadi slug URL', () => {
    assert.equal(slugify('Villa Uluwatu 2023'), 'villa-uluwatu-2023');
    assert.equal(slugify('  Rumah   Tinggal -- Sanur  '), 'rumah-tinggal-sanur');
    assert.equal(slugify('Kafé & Resto!'), 'kaf-resto');
  });

  it('tidak pernah menghasilkan slug kosong', () => {
    assert.notEqual(slugify('!!!'), '');
    assert.notEqual(slugify('   '), '');
    assert.match(slugify('???'), /^[a-z0-9-]+$/);
  });
});

describe('isUuid', () => {
  it('mengenali UUID yang sah', () => {
    assert.equal(isUuid('00000000-0000-4000-8000-000000000000'), true);
    assert.equal(isUuid('3F2504E0-4F89-41D3-9A0C-0305E82C3301'), true);
  });

  it('menolak teks lain', () => {
    for (const bad of ['', 'bukan-uuid', '00000000-0000-4000-8000-00000000000', undefined, null]) {
      assert.equal(isUuid(bad), false, String(bad));
    }
  });
});

describe('formatDate', () => {
  it('memakai format tanggal Indonesia', () => {
    assert.equal(formatDate(new Date('2024-08-17T10:00:00Z')), '17 Agustus 2024');
  });
});
