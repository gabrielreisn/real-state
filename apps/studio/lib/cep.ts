/** Pure helpers behind the CEP field: formatting, address parsing, and suggestions from other listings. */

/** "29101010" or "29101-010" → "29101-010"; partial input stays as typed digits ("2910"). */
export const formatCep = (input: string) => {
  const digits = input.replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
};

export const normalizeText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^(av|avenida)\.?\s/, 'avenida ')
    .replace(/^(r|rua)\.?\s/, 'rua ')
    .replace(/\s+/g, ' ')
    .trim();

/** "00", "sn", "s/n", "S.N." : stored by the old site when the number was unknown. */
const NO_NUMBER = /^(0+|s\.?\s*\/?\s*n\.?[ºo°]?)$/i;

/** "Rua Neves Armond, 210" → { street: "Rua Neves Armond", number: "210" }. Placeholder numbers count as none. */
export function splitAddress(address: string | null | undefined) {
  const text = (address ?? '').trim();
  const comma = text.lastIndexOf(',');
  if (comma < 0) return { street: text, number: '' };
  const number = text.slice(comma + 1).trim();
  return { street: text.slice(0, comma).trim(), number: NO_NUMBER.test(number) ? '' : number };
}

export const joinAddress = (street: string, number: string) => (number ? `${street}, ${number}` : street);

export const sameStreet = (a: string, b: string) => Boolean(a && b) && normalizeText(a) === normalizeText(b);

export type SiblingListing = { address?: string | null; condominium?: string | null; inCondominium?: boolean | null };
export type AddressSuggestion = { number: string; condominium: string; inCondominium: boolean };

/**
 * The distinct number + condominium pairs other listings with the same CEP use, most common first.
 * A CEP covers a stretch of street, so several buildings can share one.
 */
export function addressSuggestions(siblings: SiblingListing[]) {
  const counts = new Map<string, { suggestion: AddressSuggestion; count: number }>();
  for (const sibling of siblings) {
    const suggestion = {
      number: splitAddress(sibling.address).number,
      condominium: sibling.condominium?.trim() ?? '',
      inCondominium: Boolean(sibling.inCondominium || sibling.condominium?.trim()),
    };
    if (!suggestion.number && !suggestion.condominium) continue;
    const key = `${suggestion.number.toLowerCase()}|${normalizeText(suggestion.condominium)}`;
    const entry = counts.get(key) ?? { suggestion, count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).map((entry) => entry.suggestion);
}

/** ViaCEP's "complemento" for street-segment CEPs, e.g. "de 737 a 995 - lado ímpar" → "números de 737 a 995, lado ímpar". */
export function numberRangeHint(complemento: string | undefined) {
  const text = complemento?.trim();
  if (!text || !/\d|lado/i.test(text)) return '';
  return `Este CEP cobre ${/^lado/i.test(text) ? 'o' : 'os números'} ${text.replace(/\s+-\s+/g, ', ')}.`;
}
