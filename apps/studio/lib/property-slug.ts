import type { SanityClient, SlugSourceFn } from 'sanity';
import { slugify } from '../schemas/slug';
import { STUDIO_API_VERSION } from './property-code';

export type SlugFacts = { type?: string; bedrooms?: number; neighborhood?: string; city?: string };

/** Lowercase letters and numbers in groups joined by single hyphens, as `slugify` produces. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MAX_LENGTH = 96;

/**
 * "apartamento-3-quartos-jardim-camburi-vitoria": what the listing is and where. The code is
 * already in the URL (/imovel/<code>/<slug>), so slugs don't need to be unique.
 * Empty until the type and a neighborhood or city are known.
 */
export function buildPropertySlug({ type, bedrooms, neighborhood, city }: SlugFacts) {
  if (!type || !(neighborhood || city)) return '';
  const rooms = bedrooms && bedrooms > 0 ? `${bedrooms} ${bedrooms === 1 ? 'quarto' : 'quartos'}` : '';
  return slugify([type, rooms, neighborhood, city].filter(Boolean).join(' '));
}

export const fetchNeighborhood = (client: SanityClient, id: string) =>
  client.fetch<{ name?: string; city?: string } | null>(`*[_id == $id][0]{ name, city }`, { id });

/** What the slug field's "Generate" button uses; the same rule the field applies on its own. */
export const propertySlugSource: SlugSourceFn = async (document, { getClient }) => {
  const doc = document as { type?: string; bedrooms?: number; city?: string; neighborhood?: { _ref?: string } };
  const place = doc.neighborhood?._ref ? await fetchNeighborhood(getClient({ apiVersion: STUDIO_API_VERSION }), doc.neighborhood._ref) : null;
  return buildPropertySlug({ type: doc.type, bedrooms: doc.bedrooms, neighborhood: place?.name, city: place?.city ?? doc.city });
};
