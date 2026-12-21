import type { SanityClient } from 'sanity';

export const STUDIO_API_VERSION = '2025-02-19';

const numeric = (codes: (string | null)[]) => codes.filter((code): code is string => /^\d+$/.test(code ?? '')).map(Number);

/**
 * The next listing code: one above the highest code among published listings. Codes are stored as
 * strings ("0740", "1170"), so they are compared as numbers here, not in GROQ. Unpublished drafts
 * don't count, so an abandoned draft doesn't leave a gap.
 */
export async function nextPropertyCode(client: SanityClient) {
  const codes = await client.fetch<(string | null)[]>(`*[_type == "property"].code`, {}, { perspective: 'published' });
  return String(Math.max(0, ...numeric(codes)) + 1);
}

/**
 * Other listings using this code. `published` is a clash on the live site; `draft` is another
 * unpublished listing that picked the same number (whichever is published second must change).
 */
export async function codeConflicts(client: SanityClient, code: string, publishedId: string) {
  const others = await client.fetch<string[]>(
    `*[_type == "property" && code == $code && !(_id in [$id, $draftId]) && !(_id in path("versions.**"))]._id`,
    { code, id: publishedId, draftId: `drafts.${publishedId}` },
    { perspective: 'raw' },
  );
  const published = others.some((id) => !id.startsWith('drafts.'));
  return { published, draft: !published && others.length > 0 };
}
