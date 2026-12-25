import { afterEach, describe, expect, it, vi } from 'vitest';

import { compare, fetchSources, parseCwes } from '../../scripts/security-sources.js';

const record = {
  edition: '2025',
  categories: { 'A01_2025-Access': { status: 'covered', note: '', cwes: ['CWE-22', 'CWE-639'] } },
  ecc: 'abc',
};
const current = {
  edition: '2025',
  categories: { 'A01_2025-Access': ['CWE-22', 'CWE-639'] },
  ecc: 'abc',
};

const stubFetch = (page: string, pages = ['A01_2025-Access.md', 'index.md']) => {
  const respond = (url: string) => {
    if (url === 'page') {
      return new Response(page);
    }
    if (url.endsWith('/docs/en')) {
      return Response.json(pages.map((name) => ({ name, download_url: 'page' })));
    }

    return Response.json(
      url.includes('ECC')
        ? [{ name: 'SKILL.md', sha: 'abc' }]
        : [{ name: '2021' }, { name: '2025' }, { name: '2021-2003_Comparison' }]
    );
  };

  vi.stubGlobal('fetch', (url: string) => Promise.resolve(respond(url)));
};

describe('security-sources', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists each CWE once, in numeric order', () => {
    expect(parseCwes('CWE-639 CWE-22 [CWE-639](x)')).toStrictEqual(['CWE-22', 'CWE-639']);
  });

  it('reports nothing when the sources match the record', () => {
    expect(compare(record, current)).toStrictEqual([]);
  });

  it('reports a new edition, changed ids, changed categories and a changed ECC file', () => {
    const lines = compare(record, {
      edition: '2029',
      categories: { 'A01_2025-Access': ['CWE-22', 'CWE-918'], 'A02_2025-New': ['CWE-1'] },
      ecc: 'def',
    });

    expect(lines).toStrictEqual([
      expect.stringContaining('folder 2029 exists'),
      'A01_2025-Access (covered): added CWE-918',
      'A01_2025-Access (covered): removed CWE-639',
      'A02_2025-New: new category',
      expect.stringContaining('ECC security-review changed'),
    ]);
    expect(compare(record, { ...current, categories: {} })).toStrictEqual([
      'A01_2025-Access: category removed',
    ]);
  });

  it('reads the edition, the category pages and the ECC file', async () => {
    stubFetch('CWE-639 CWE-22');

    expect(await fetchSources('2025')).toStrictEqual(current);
  });

  it('fails instead of reporting no change when a page or the layout is unreadable', async () => {
    stubFetch('no ids here');
    await expect(fetchSources('2025')).rejects.toThrow('page format changed');

    stubFetch('', ['index.md']);
    await expect(fetchSources('2025')).rejects.toThrow('layout changed');

    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 503 })));
    await expect(fetchSources('2025')).rejects.toThrow('503');
  });
});
