// @vitest-environment node
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clearContentCache, setContentRoot } from '@/lib/content/loader';
import { GET, dynamic, dynamicParams, generateStaticParams } from '@/app/og/[section]/[file]/route';

const SITE_FIXTURES = path.join(process.cwd(), 'test', 'fixtures', 'content', 'site');
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

beforeAll(() => {
  clearContentCache();
  setContentRoot(SITE_FIXTURES);
});
afterAll(() => {
  setContentRoot();
  clearContentCache();
});

describe('OG image route', () => {
  it('is static and enumerates .png files', () => {
    expect(dynamic).toBe('force-static');
    expect(dynamicParams).toBe(false);
    const params = generateStaticParams();
    expect(params.length).toBe(5);
    expect(params.every((p) => p.file.endsWith('.png'))).toBe(true);
  });

  it('renders a 1200x630 PNG for a record and for a draft', async () => {
    for (const file of ['fixture-linear-programs.png', 'fixture-draft-note.png']) {
      const res = await GET(new Request('http://localhost/og'), { params: Promise.resolve({ section: 'posts', file }) });
      expect(res.headers.get('content-type')).toBe('image/png');
      const bytes = new Uint8Array(await res.arrayBuffer());
      expect([...bytes.slice(0, 8)]).toEqual(PNG_SIGNATURE);
      const view = new DataView(bytes.buffer);
      expect(view.getUint32(16)).toBe(1200);
      expect(view.getUint32(20)).toBe(630);
    }
  }, 30_000);
});
