import { useEffect, useRef, useState } from 'react';
import { Button, Flex, Stack, Text } from '@sanity/ui';
import { getPublishedId, set, useClient, useFormValue, type StringInputProps } from 'sanity';
import { codeConflicts, nextPropertyCode, STUDIO_API_VERSION } from '../lib/property-code';

/**
 * Fills an empty code with the next one after the last published listing (new listings, and
 * drafts created before codes were automatic), and offers that next code when this one is taken.
 */
export function CodeInput(props: StringInputProps) {
  const { value, onChange, readOnly, renderDefault } = props;
  const client = useClient({ apiVersion: STUDIO_API_VERSION });
  const documentId = (useFormValue(['_id']) as string | undefined) ?? '';
  const [next, setNext] = useState<string | null>(null);
  const [taken, setTaken] = useState(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // Fill once per opened form, so an editor can clear the field to type another code.
  const filled = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const nextCode = await nextPropertyCode(client);
      if (!active) return;
      setNext(nextCode);
      if (!value) {
        if (!readOnly && !filled.current) {
          filled.current = true;
          onChangeRef.current(set(nextCode));
        }
        return setTaken(false);
      }
      const conflicts = await codeConflicts(client, value, getPublishedId(documentId));
      if (active) setTaken(conflicts.published);
    })().catch((error) => console.warn('Could not compute the next listing code', error));
    return () => {
      active = false;
    };
  }, [client, documentId, value, readOnly]);

  return (
    <Stack gap={2}>
      {renderDefault(props)}
      {taken && next && next !== value && !readOnly ? (
        <Flex align="center" gap={3}>
          <Button mode="ghost" tone="primary" fontSize={1} padding={2} text={`Usar o próximo código (${next})`} onClick={() => onChange(set(next))} />
        </Flex>
      ) : null}
      {!value && next ? (
        <Text size={1} muted>
          Próximo após o último imóvel publicado: {next}
        </Text>
      ) : null}
    </Stack>
  );
}
