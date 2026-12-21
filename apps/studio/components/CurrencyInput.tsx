import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TextInput } from '@sanity/ui';
import { set, type NumberInputProps, unset } from 'sanity';
import { caretAfterMask, formatBrl, maskBrl, parseBrl } from '../lib/brl';

const PREFIX = 'R$ ';
const display = (masked: string) => (masked ? `${PREFIX}${masked}` : '');

/**
 * Reais with Brazilian formatting while typing ("R$ 1.250.000,00"), stored as a plain number.
 * The value is saved on every keystroke, so publishing without leaving the field keeps it.
 */
export function CurrencyInput({ value, onChange, elementProps, readOnly }: NumberInputProps) {
  const numeric = typeof value === 'number' ? value : undefined;
  const [text, setText] = useState(display(formatBrl(numeric)));
  const input = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);

  // Follow changes made elsewhere (another editor, undo) unless they match what is typed.
  useEffect(() => {
    if (parseBrl(text) !== numeric) setText(display(formatBrl(numeric)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numeric]);

  useLayoutEffect(() => {
    if (caret.current === null || !input.current) return;
    input.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text]);

  return (
    <TextInput
      {...elementProps}
      ref={(node) => {
        input.current = node;
        (elementProps.ref as { current: HTMLInputElement | null }).current = node;
      }}
      inputMode="decimal"
      readOnly={readOnly}
      placeholder="R$ 0"
      value={text}
      onChange={(event) => {
        const raw = event.currentTarget.value;
        const position = event.currentTarget.selectionStart ?? raw.length;
        const masked = maskBrl(raw);
        const next = display(masked);
        // "R$ " has no digits, so the caret lands after the same digits; never inside the prefix.
        caret.current = next ? Math.max(PREFIX.length, caretAfterMask(next, raw.slice(0, position).replace(/[^\d,]/g, '').length)) : 0;
        setText(next);
        const amount = parseBrl(masked);
        onChange(amount === undefined ? unset() : set(amount));
      }}
      onBlur={(event) => {
        // Tidy up on leaving: "1.500," → "1.500", "850,5" → "850,50".
        setText(display(formatBrl(parseBrl(text))));
        elementProps.onBlur?.(event);
      }}
    />
  );
}
