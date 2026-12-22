import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Autocomplete } from '@sanity/ui/autocomplete';
import { Button, Card, Flex, Text } from '@sanity/ui';
import { useToast } from '@sanity/ui/toast';
import { TrashIcon } from '@sanity/icons/Trash';
import { set, unset, useClient, type StringInputProps } from 'sanity';
import { STUDIO_API_VERSION } from '../lib/property-code';
import {
  addPropertyType,
  BASE_PROPERTY_TYPES,
  findPropertyType,
  loadPropertyTypes,
  mergePropertyTypes,
  PROPERTY_TYPE_MAX_LENGTH,
  removePropertyType,
  tidyPropertyType,
  typeKey,
} from '../lib/property-type';

const NEW = '\u0000new:';

type Option = { value: string };

// The remove button only shows on the row under the mouse or the keyboard, and while it asks to confirm.
const HOVER_CSS = `
  [data-property-type-option] [data-property-type-remove] { opacity: 0; transition: opacity 120ms; }
  [data-property-type-option]:hover [data-property-type-remove],
  li[aria-selected='true'] [data-property-type-option] [data-property-type-remove],
  [data-property-type-remove]:focus-visible,
  [data-property-type-remove][data-confirming] { opacity: 1; }
`;

const listings = (count: number) => (count === 1 ? '1 imóvel' : `${count} imóveis`);

/**
 * Type-ahead over the saved types. Typing a type that doesn't exist offers to add it, and any type
 * can be removed from the list from its own row, so there's no separate settings page.
 */
export function PropertyTypeInput(props: StringInputProps) {
  const { value, onChange, readOnly, elementProps } = props;
  const client = useClient({ apiVersion: STUDIO_API_VERSION });
  const toast = useToast();
  const [types, setTypes] = useState<string[]>(BASE_PROPERTY_TYPES);
  const [query, setQuery] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadPropertyTypes(client)
      .then((loaded) => active && setTypes(loaded))
      .catch((error) => console.warn('Could not load property types', error));
    return () => {
      active = false;
    };
  }, [client]);

  const options = useMemo<Option[]>(() => {
    const known = value ? mergePropertyTypes(types, [value]) : types;
    const list: Option[] = known.map((type) => ({ value: type }));
    const typed = tidyPropertyType(query ?? '').slice(0, PROPERTY_TYPE_MAX_LENGTH);
    if (typed && !findPropertyType(known, typed)) list.push({ value: `${NEW}${typed}` });
    return list;
  }, [types, value, query]);

  const choose = (selected: string) => {
    if (!selected) return onChange(unset());
    const typed = selected.startsWith(NEW) ? selected.slice(NEW.length) : selected;
    const existing = findPropertyType(types, typed);
    onChange(set(existing ?? typed));
    setQuery(null);
    if (existing) return;
    setTypes((current) => mergePropertyTypes(current, [typed]));
    addPropertyType(client, types, typed).catch((error) => {
      console.warn('Could not save the new property type', error);
      toast.push({ status: 'warning', title: `“${typed}” foi usado aqui, mas não entrou na lista de tipos.` });
    });
  };

  const remove = async (event: MouseEvent, type: string) => {
    // The option row selects on click; the remove button must not.
    event.stopPropagation();
    event.preventDefault();
    if (confirming !== type) return setConfirming(type);
    setConfirming(null);
    setRemoving(type);
    try {
      const inUse = await removePropertyType(client, types, type);
      setTypes((current) => current.filter((existing) => typeKey(existing) !== typeKey(type)));
      toast.push({
        status: 'success',
        title: `Tipo “${type}” removido da lista.`,
        description: inUse > 0 ? `${listings(inUse)} continuam com esse tipo até serem editados.` : undefined,
      });
    } catch (error) {
      console.warn('Could not remove the property type', error);
      toast.push({ status: 'error', title: `Não foi possível remover “${type}”.` });
    } finally {
      setRemoving(null);
    }
  };

  return (
    <>
      <style>{HOVER_CSS}</style>
      <Autocomplete<Option>
        id={elementProps.id}
        ref={elementProps.ref}
        onFocus={elementProps.onFocus}
        onBlur={elementProps.onBlur}
        readOnly={readOnly}
        value={value ?? ''}
        options={options}
        openButton
        openOnFocus
        placeholder="Digite ou escolha um tipo"
        onQueryChange={setQuery}
        onSelect={choose}
        onChange={(next) => (next ? undefined : onChange(unset()))}
        filterOption={(q, option) => option.value.startsWith(NEW) || typeKey(option.value).includes(typeKey(q))}
        renderValue={(current) => (current.startsWith(NEW) ? current.slice(NEW.length) : current)}
        renderOption={(option) => {
          if (option.value.startsWith(NEW)) {
            return (
              <Card padding={3} radius={2} style={{ cursor: 'pointer' }}>
                <Text size={1} weight="medium">
                  + Adicionar tipo “{option.value.slice(NEW.length)}”
                </Text>
              </Card>
            );
          }
          // The open listing's own type stays: removing it would only bring it back here.
          const removable = !readOnly && !(value && typeKey(value) === typeKey(option.value));
          const asking = confirming === option.value;
          return (
            <Card padding={1} paddingLeft={3} radius={2} style={{ cursor: 'pointer' }} data-property-type-option="" onMouseLeave={() => asking && setConfirming(null)}>
              <Flex align="center" gap={2} style={{ minHeight: 33 }}>
                <Text size={1} style={{ flex: 1 }}>
                  {option.value}
                </Text>
                {removable ? (
                  <Button
                    data-property-type-remove=""
                    data-confirming={asking ? '' : undefined}
                    icon={asking ? undefined : TrashIcon}
                    text={asking ? 'Remover' : undefined}
                    mode={asking ? 'default' : 'bleed'}
                    tone="critical"
                    fontSize={1}
                    padding={2}
                    title={asking ? `Clique para remover “${option.value}” da lista` : `Remover “${option.value}” da lista`}
                    aria-label={`Remover “${option.value}” da lista`}
                    loading={removing === option.value}
                    disabled={removing !== null}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={(event) => remove(event, option.value)}
                  />
                ) : null}
              </Flex>
            </Card>
          );
        }}
      />
    </>
  );
}
