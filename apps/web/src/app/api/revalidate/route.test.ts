import { encodeSignatureHeader, SIGNATURE_HEADER_NAME } from '@sanity/webhook';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTag = vi.fn();
vi.mock('next/cache', () => ({ revalidateTag: (...args: unknown[]) => revalidateTag(...args) }));

const { POST } = await import('./route');

const SECRET = 'test-secret';
const request = async (body: object, secret = SECRET) => {
  const payload = JSON.stringify(body);
  const signature = await encodeSignatureHeader(payload, Date.now(), secret);
  return new NextRequest('https://example.com/api/revalidate', { method: 'POST', body: payload, headers: { [SIGNATURE_HEADER_NAME]: signature } });
};

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    vi.stubEnv('SANITY_REVALIDATE_SECRET', SECRET);
    revalidateTag.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it('expires all cached content for a signed request', async () => {
    const response = await POST(await request({ _type: 'property', _id: 'property-1170' }));
    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('sanity-content', 'max');
  });

  it('rejects a request signed with another secret', async () => {
    const response = await POST(await request({ _type: 'property' }, 'wrong'));
    expect(response.status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('refuses to run without a configured secret', async () => {
    vi.stubEnv('SANITY_REVALIDATE_SECRET', '');
    expect((await POST(await request({}))).status).toBe(500);
  });
});
