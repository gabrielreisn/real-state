import { useEffect, useRef, useState } from 'react';
import { Stack, Text } from '@sanity/ui';
import { getPublishedId, set, useClient, useFormValue, type SlugInputProps } from 'sanity';
import { STUDIO_API_VERSION } from '../lib/property-code';
import { buildPropertySlug, fetchNeighborhood } from '../lib/property-slug';

/**
 * Keeps the slug in step with the listing's type, bedrooms and location until the listing is
 * first published, or until the editor writes a slug of their own. Published URLs stay put
 * (the "Generate" button still refreshes them on request; old URLs redirect).
 */
export function PropertySlugInput(props: SlugInputProps) {
  const { value, onChange, renderDefault } = props;
  const client = useClient({ apiVersion: STUDIO_API_VERSION });
  const documentId = useFormValue(['_id']) as string | undefined;
  const type = useFormValue(['type']) as string | undefined;
  const bedrooms = useFormValue(['bedrooms']) as number | undefined;
  const city = useFormValue(['city']) as string | undefined;
  const neighborhoodRef = (useFormValue(['neighborhood']) as { _ref?: string } | undefined)?._ref;
  const [place, setPlace] = useState<{ ref: string; name?: string; city?: string } | null>(null);
  // Whether a published version exists, as checked for a given suggestion.
  const [check, setCheck] = useState<{ suggestion: string; published: boolean } | null>(null);
  const current = value?.current ?? '';

  useEffect(() => {
    if (!neighborhoodRef) return setPlace(null);
    let active = true;
    fetchNeighborhood(client, neighborhoodRef).then((result) => active && setPlace({ ref: neighborhoodRef, ...result }));
    return () => {
      active = false;
    };
  }, [client, neighborhoodRef]);

  const placeReady = !neighborhoodRef || place?.ref === neighborhoodRef;
  const suggestion = placeReady
    ? buildPropertySlug({ type, bedrooms, neighborhood: neighborhoodRef ? place?.name : undefined, city: neighborhoodRef ? place?.city : city })
    : '';

  // Whether the slug is still ours to update: empty, or equal to what we would generate.
  const managed = useRef<boolean | null>(null);
  if (managed.current === null && suggestion) managed.current = !current || current === suggestion;
  if (suggestion && current === suggestion) managed.current = true;

  useEffect(() => {
    if (!documentId) return;
    let active = true;
    client
      .fetch<boolean>(`count(*[_id == $id]) > 0`, { id: getPublishedId(documentId) }, { perspective: 'raw' })
      .then((published) => active && setCheck({ suggestion, published }));
    return () => {
      active = false;
    };
    // Checked again whenever the suggestion changes, so a first publish mid-session is noticed.
  }, [client, documentId, suggestion]);

  useEffect(() => {
    const unpublished = check?.suggestion === suggestion && !check.published;
    if (unpublished && managed.current && suggestion && suggestion !== current) onChange(set({ _type: 'slug', current: suggestion }));
  }, [check, suggestion, current, onChange]);

  return (
    <Stack gap={2}>
      {renderDefault({
        ...props,
        onChange: (patch) => {
          managed.current = false;
          onChange(patch);
        },
      })}
      {check && !check.published && managed.current !== false ? (
        <Text size={1} muted>
          {suggestion ? 'Atualizado automaticamente com o tipo, os quartos e o bairro.' : 'Preencha o tipo e o bairro (ou a cidade) para gerar o slug.'}
        </Text>
      ) : null}
    </Stack>
  );
}
