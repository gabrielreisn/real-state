import { getPublishedId, type SanityClient } from 'sanity';

/** Offered until the list is edited for the first time; after that the stored list is the source. */
export const BASE_PROPERTY_TYPES = [
  'Apartamento', 'Casa', 'Casa Comercial', 'Casa em Condomínio', 'Chácara', 'Cobertura', 'Comercial', 'Fazenda',
  'Galpão', 'Loja Comercial', 'Residencial e Comercial', 'Sala Comercial', 'Sítio', 'Sobrado', 'Terreno', 'Terreno Comercial',
];

export const PROPERTY_TYPE_MAX_LENGTH = 40;

/** One hidden document holds the list, managed from the Tipo field itself. */
export const PROPERTY_TYPE_LIST_ID = 'propertyTypeList';
export const PROPERTY_TYPE_LIST_TYPE = 'propertyTypeList';

const LOWERCASE_WORDS = new Set(['a', 'as', 'o', 'os', 'e', 'em', 'de', 'do', 'da', 'dos', 'das', 'para', 'com']);

/** Comparison key: case, accents and spacing don't make a different type. */
export const typeKey = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** "  casa  em condominio" → "Casa em Condominio", matching how the existing types are written. */
export const tidyPropertyType = (value: string) =>
  value
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word, index) => {
      const lower = word.toLocaleLowerCase('pt-BR');
      if (index > 0 && LOWERCASE_WORDS.has(lower)) return lower;
      return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
    })
    .join(' ');

/** One spelling per type, sorted. */
export function mergePropertyTypes(...lists: (string | null | undefined)[][]): string[] {
  const byKey = new Map<string, string>();
  for (const type of lists.flat()) {
    if (!type?.trim()) continue;
    const key = typeKey(type);
    if (!byKey.has(key)) byKey.set(key, type.trim());
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** The existing spelling of a typed type, if there is one. */
export const findPropertyType = (types: string[], value: string) => types.find((type) => typeKey(type) === typeKey(value));

export function usageByType(listings: { _id: string; type: string }[]): Record<string, number> {
  const ids: Record<string, Set<string>> = {};
  for (const { _id, type } of listings) (ids[typeKey(type)] ??= new Set()).add(getPublishedId(_id));
  return Object.fromEntries(Object.entries(ids).map(([key, set]) => [key, set.size]));
}

/** The saved list; before it's first edited, the base types plus every type a listing uses. */
export async function loadPropertyTypes(client: SanityClient): Promise<string[]> {
  const { stored, used } = await client.fetch<{ stored: string[] | null; used: string[] }>(
    `{ "stored": *[_id == $id][0].types, "used": array::unique(*[_type == "property" && defined(type)].type) }`,
    { id: PROPERTY_TYPE_LIST_ID },
    { perspective: 'raw' },
  );
  return stored ? mergePropertyTypes(stored) : mergePropertyTypes(BASE_PROPERTY_TYPES, used);
}

/** Creates the list from what the field currently shows, the first time it's edited. */
const ensureList = (client: SanityClient, shown: string[]) =>
  client.transaction().createIfNotExists({ _id: PROPERTY_TYPE_LIST_ID, _type: PROPERTY_TYPE_LIST_TYPE, types: shown });

export async function addPropertyType(client: SanityClient, shown: string[], type: string) {
  await ensureList(client, shown)
    .patch(PROPERTY_TYPE_LIST_ID, (patch) => patch.setIfMissing({ types: [] }).append('types', [type]))
    .commit({ visibility: 'async' });
}

/** Removes a type from the list. Listings keep it until edited; returns how many still use it. */
export async function removePropertyType(client: SanityClient, shown: string[], type: string): Promise<number> {
  const { stored, listings } = await client.fetch<{ stored: string[] | null; listings: { _id: string; type: string }[] }>(
    `{ "stored": *[_id == $id][0].types, "listings": *[_type == "property" && defined(type)]{ _id, type } }`,
    { id: PROPERTY_TYPE_LIST_ID },
    { perspective: 'raw' },
  );
  const remaining = (stored ?? shown).filter((existing) => typeKey(existing) !== typeKey(type));
  await ensureList(client, shown).patch(PROPERTY_TYPE_LIST_ID, (patch) => patch.set({ types: remaining })).commit();
  return usageByType(listings)[typeKey(type)] ?? 0;
}
