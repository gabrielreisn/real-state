import { useEffect, useRef, useState } from 'react';
import { Button, Card, Flex, Spinner, Stack, Text, TextInput } from '@sanity/ui';
import { getPublishedId, set, unset, useClient, useDocumentOperation, useFormValue, type StringInputProps } from 'sanity';
import { addressSuggestions, type AddressSuggestion, formatCep, joinAddress, normalizeText, numberRangeHint, sameStreet, splitAddress } from '../lib/cep';
import { STUDIO_API_VERSION } from '../lib/property-code';
import { slugify } from '../schemas/slug';

type ViaCep = { logradouro?: string; complemento?: string; bairro?: string; localidade?: string; uf?: string; erro?: boolean | string };

type NewNeighborhood = { name: string; city: string; state: string };

type Result = {
  tone: 'positive' | 'caution';
  /** What was written into the form. */
  filled: string[];
  /** What the editor should know or check. */
  notes: string[];
  /** Number + condominium pairs to pick from when other listings with this CEP disagree. */
  choices: AddressSuggestion[];
  street: string;
  newNeighborhood?: NewNeighborhood;
};

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'done'; result: Result } | { kind: 'error'; message: string };

const describe = ({ number, condominium }: AddressSuggestion) => [number && `nº ${number}`, condominium].filter(Boolean).join(' · ');

/**
 * CEP with a 00000-000 mask. A complete CEP fills, without overwriting what the editor wrote:
 * - from ViaCEP (browser-callable, no key): the street, and the neighborhood (or the city when
 *   that neighborhood isn't registered yet, with a button to register it);
 * - from other listings with the same CEP: the number, condominium name and "Em condomínio".
 *   A CEP never identifies a number on its own, only a stretch of street.
 */
export function CepInput({ value, onChange, elementProps, readOnly }: StringInputProps) {
  const client = useClient({ apiVersion: STUDIO_API_VERSION });
  const documentId = (useFormValue(['_id']) as string | undefined) ?? '';
  const documentType = (useFormValue(['_type']) as string | undefined) ?? 'property';
  const address = (useFormValue(['address']) as string | undefined) ?? '';
  const condominium = (useFormValue(['condominium']) as string | undefined) ?? '';
  const inCondominium = useFormValue(['inCondominium']) as boolean | undefined;
  const city = (useFormValue(['city']) as string | undefined) ?? '';
  const neighborhood = useFormValue(['neighborhood']) as { _ref?: string } | undefined;
  const { patch } = useDocumentOperation(getPublishedId(documentId), documentType);
  const [text, setText] = useState(value ?? '');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);

  // Follow changes made elsewhere (another editor, undo) without fighting the editor's typing.
  useEffect(() => {
    if (formatCep(text) !== (value ?? '')) setText(value ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => () => request.current?.abort(), []);

  async function lookup(cep: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStatus({ kind: 'loading' });
    try {
      const publishedId = getPublishedId(documentId);
      const [via, siblings] = await Promise.all([
        fetch(`https://viacep.com.br/ws/${cep.replace('-', '')}/json/`, { signal: controller.signal }).then((response) => {
          if (!response.ok) throw new Error(`ViaCEP ${response.status}`);
          return response.json() as Promise<ViaCep>;
        }),
        client.fetch<{ address?: string; condominium?: string; inCondominium?: boolean }[]>(
          `*[_type == "property" && cep == $cep && !(_id in [$id, $draftId]) && !(_id in path("versions.**"))]{ address, condominium, inCondominium }`,
          { cep, id: publishedId, draftId: `drafts.${publishedId}` },
          { perspective: 'raw' },
        ),
      ]);
      if (via.erro) return setStatus({ kind: 'error', message: 'CEP não encontrado. Confira os números.' });

      const changes: Record<string, unknown> = {};
      const unsetFields: string[] = [];
      const filled: string[] = [];
      const notes: string[] = [];
      const suggestions = addressSuggestions(siblings);

      // Street from ViaCEP; the number stays when the street is the same, or comes from other listings.
      const current = splitAddress(address);
      const street = via.logradouro?.trim() || current.street;
      let number = sameStreet(current.street, street) ? current.number : '';
      const withNumber = suggestions.filter((suggestion) => suggestion.number);
      if (!number && withNumber.length === 1) number = withNumber[0].number;
      const nextAddress = joinAddress(street, number);
      if (street && nextAddress !== address.trim()) {
        changes.address = nextAddress;
        filled.push(`Endereço: ${nextAddress}`);
      }
      if (street && !number) notes.push(`Complete o endereço com o número. ${numberRangeHint(via.complemento)}`.trim());

      // Condominium from other listings with this CEP, only when they agree and the field is empty.
      const withCondominium = suggestions.filter((suggestion) => suggestion.condominium);
      if (!condominium && withCondominium.length === 1 && (!number || withCondominium[0].number === number || !withCondominium[0].number)) {
        changes.condominium = withCondominium[0].condominium;
        filled.push(`Condomínio: ${withCondominium[0].condominium}`);
        if (inCondominium === undefined) changes.inCondominium = true;
      }
      const choices = suggestions.length > 1 ? suggestions : [];
      if (choices.length) notes.push('Outros imóveis com este CEP estão em endereços diferentes. Escolha um abaixo se for o mesmo prédio.');

      // Neighborhood: link the registered one; otherwise fill the city and offer to register it.
      let newNeighborhood: NewNeighborhood | undefined;
      if (via.bairro && via.localidade) {
        const candidates = await client.fetch<{ _id: string; name: string }[]>(
          `*[_type == "neighborhood" && !(_id in path("drafts.**")) && lower(city) == lower($city)]{ _id, name }`,
          { city: via.localidade },
        );
        const match = candidates.find((candidate) => normalizeText(candidate.name) === normalizeText(via.bairro!));
        if (!neighborhood?._ref && match) {
          changes.neighborhood = { _type: 'reference', _ref: match._id };
          if (city) unsetFields.push('city');
          filled.push(`Bairro: ${match.name}`);
        } else if (!neighborhood?._ref) {
          if (city !== via.localidade) {
            changes.city = via.localidade;
            filled.push(`Cidade: ${via.localidade}`);
          }
          newNeighborhood = { name: via.bairro, city: via.localidade, state: via.uf ?? 'ES' };
          notes.push(`O bairro "${via.bairro}" ainda não está cadastrado.`);
        } else if (neighborhood._ref !== match?._id) {
          notes.push(`Pelo CEP, o bairro é "${via.bairro}" (${via.localidade}). Confira o campo Bairro.`);
        }
      }

      if (controller.signal.aborted) return;
      const patches = [...(Object.keys(changes).length ? [{ set: changes }] : []), ...(unsetFields.length ? [{ unset: unsetFields }] : [])];
      if (patches.length) patch.execute(patches);
      setStatus({
        kind: 'done',
        result: { tone: notes.length ? 'caution' : 'positive', filled, notes, choices, street, newNeighborhood },
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn('CEP lookup failed', error);
      setStatus({ kind: 'error', message: 'Não foi possível consultar o CEP agora. Preencha o endereço manualmente.' });
    }
  }

  function applyChoice(result: Result, choice: AddressSuggestion) {
    const changes: Record<string, unknown> = { address: joinAddress(result.street, choice.number) };
    if (choice.condominium) changes.condominium = choice.condominium;
    if (choice.inCondominium) changes.inCondominium = true;
    patch.execute([{ set: changes }]);
    setStatus({ kind: 'done', result: { ...result, tone: 'positive', choices: [], filled: [...result.filled, `Escolhido: ${describe(choice)}`], notes: [] } });
  }

  async function registerNeighborhood(result: Result, place: NewNeighborhood) {
    setBusy(true);
    try {
      // Same id scheme as the importer, so registering twice reuses the first one.
      const id = `neighborhood-${slugify(place.city)}-${slugify(place.name)}`;
      await client.createIfNotExists({ _id: id, _type: 'neighborhood', ...place, slug: { _type: 'slug', current: slugify(place.name) } });
      patch.execute([{ set: { neighborhood: { _type: 'reference', _ref: id } } }, { unset: ['city'] }]);
      setStatus({
        kind: 'done',
        result: { ...result, newNeighborhood: undefined, filled: [...result.filled.filter((line) => !line.startsWith('Cidade:')), `Bairro cadastrado: ${place.name}`], notes: result.notes.filter((note) => !note.includes(place.name)) },
      });
    } catch (error) {
      console.warn('Neighborhood registration failed', error);
      setStatus({ kind: 'error', message: `Não foi possível cadastrar o bairro "${place.name}". Cadastre-o em Bairros.` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap={3}>
      <TextInput
        {...elementProps}
        readOnly={readOnly}
        inputMode="numeric"
        autoComplete="postal-code"
        placeholder="00000-000"
        maxLength={9}
        value={text}
        onChange={(event) => {
          const next = formatCep(event.currentTarget.value);
          setText(next);
          onChange(next ? set(next) : unset());
          if (next.length === 9 && next !== value) void lookup(next);
          else if (next.length < 9) setStatus({ kind: 'idle' });
        }}
      />
      {status.kind === 'loading' ? (
        <Flex align="center" gap={2}>
          <Spinner muted />
          <Text size={1} muted>
            Buscando endereço…
          </Text>
        </Flex>
      ) : null}
      {status.kind === 'error' ? (
        <Card tone="caution" padding={3} radius={2} border>
          <Text size={1}>{status.message}</Text>
        </Card>
      ) : null}
      {status.kind === 'done' ? (
        <Card tone={status.result.tone} padding={3} radius={2} border>
          <Stack gap={3}>
            {status.result.filled.length ? (
              <Text size={1} weight="medium">
                Preenchido pelo CEP: {status.result.filled.join(' · ')}
              </Text>
            ) : (
              <Text size={1}>Os campos já estavam de acordo com o CEP.</Text>
            )}
            {status.result.notes.map((note) => (
              <Text key={note} size={1}>
                {note}
              </Text>
            ))}
            {status.result.choices.length || status.result.newNeighborhood ? (
              <Flex gap={2} wrap="wrap">
                {status.result.choices.map((choice) => (
                  <Button
                    key={describe(choice)}
                    mode="ghost"
                    fontSize={1}
                    padding={2}
                    text={`Usar ${describe(choice)}`}
                    disabled={readOnly}
                    onClick={() => applyChoice(status.result, choice)}
                  />
                ))}
                {status.result.newNeighborhood ? (
                  <Button
                    mode="ghost"
                    tone="primary"
                    fontSize={1}
                    padding={2}
                    text={`Cadastrar bairro "${status.result.newNeighborhood.name}" (${status.result.newNeighborhood.city})`}
                    loading={busy}
                    disabled={readOnly}
                    onClick={() => registerNeighborhood(status.result, status.result.newNeighborhood!)}
                  />
                ) : null}
              </Flex>
            ) : null}
          </Stack>
        </Card>
      ) : null}
    </Stack>
  );
}
