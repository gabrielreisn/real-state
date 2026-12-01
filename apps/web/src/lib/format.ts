const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export const formatPrice = (price: number | null) => (price === null ? 'Preço sob consulta' : currency.format(price));

/** "R$ 750 mil", "R$ 1,5 milhão", "R$ 2 milhões". */
export function formatPriceShort(value: number) {
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `R$ ${decimal.format(millions)} ${millions < 2 ? 'milhão' : 'milhões'}`;
  }
  return `R$ ${decimal.format(value / 1000)} mil`;
}

export const plural = (count: number, singular: string, pluralForm: string) => (count === 1 ? singular : pluralForm);

/** "Jardim Camburi, Vitória", or only the city for a listing without a neighborhood. */
export const placeName = ({ neighborhood, city }: { neighborhood: string; city: string }) => [neighborhood, city].filter(Boolean).join(', ');

/**
 * The building or condominium name as people search for it ("KALENA" → "Kalena", "JC LIFE" → "JC Life"),
 * or undefined when there is none or it only repeats the neighborhood (an "Alphaville Jacuhy" house in Alphaville Jacuhy).
 */
export function condominiumName({ condominium, neighborhood }: { condominium?: string; neighborhood: string }) {
  const name = condominium
    ?.replace(/\s+_\s+/g, ' – ')
    .replace(/\S+/g, (word) => (word.length > 3 && word === word.toUpperCase() && word !== word.toLowerCase() ? word.charAt(0) + word.slice(1).toLowerCase() : word))
    .trim();
  if (!name) return undefined;
  const key = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return key(name) === key(neighborhood) ? undefined : name;
}

/** "Ed. Liverpool: Apartamento em Itapuã, Vila Velha", or without the building when the listing has none. */
export function propertyHeading(property: { type: string; neighborhood: string; city: string; condominium?: string }) {
  const building = condominiumName(property);
  const what = `${property.type} em ${placeName(property)}`;
  return building ? `${building}: ${what}` : what;
}
