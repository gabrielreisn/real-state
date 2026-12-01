import { revalidateTag } from 'next/cache';
import { type NextRequest, NextResponse } from 'next/server';
import { parseBody } from 'next-sanity/webhook';
import { CONTENT_TAG } from '@/lib/sanity/tags';

/**
 * Called by a Sanity webhook on every publish, update or delete. Expires all cached content;
 * pages refresh on their next visit, not all at once, so a publish costs one rewrite per page visited.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  if (!secret) return NextResponse.json({ message: 'Revalidation is not configured.' }, { status: 500 });

  // Waits until the change is readable everywhere, so the refreshed pages don't fetch the old version.
  const { isValidSignature, body } = await parseBody<{ _type?: string; _id?: string }>(request, secret, true);
  if (!isValidSignature) return NextResponse.json({ message: 'Invalid signature.' }, { status: 401 });

  revalidateTag(CONTENT_TAG, 'max');
  return NextResponse.json({ revalidated: true, type: body?._type ?? null, id: body?._id ?? null });
}
