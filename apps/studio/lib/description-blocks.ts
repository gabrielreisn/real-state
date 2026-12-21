/**
 * Builds the rich-text property description (`body`) from plain text. Used by the importer and
 * by the one-off migration from the old structured `description` object.
 */

export type Span = { _type: 'span'; _key: string; text: string; marks: string[] };
export type Block = {
  _type: 'block';
  _key: string;
  style: 'normal' | 'lead' | 'h3';
  listItem?: 'bullet';
  level?: number;
  markDefs: never[];
  children: Span[];
};

/** The old structured description, still stored on listings until the migration unsets it. */
export type LegacyDescription = {
  body?: string;
  headline?: string;
  intro?: string;
  highlights?: string[];
  condominiumTitle?: string;
  condominiumItems?: string[];
  whyTitle?: string;
  whyText?: string;
  closing?: string[];
  disclaimers?: string[];
};

function builder() {
  const blocks: Block[] = [];
  const add = (text: string, style: Block['style'], extra: Partial<Block> = {}, marks: string[] = []) => {
    const clean = text.trim();
    if (!clean) return;
    const key = `b${blocks.length}`;
    blocks.push({ _type: 'block', _key: key, style, markDefs: [], ...extra, children: [{ _type: 'span', _key: `${key}s`, text: clean, marks }] });
  };
  return {
    blocks,
    paragraph: (text: string) => add(text, 'normal'),
    lead: (text: string) => add(text, 'lead'),
    heading: (text: string) => add(text, 'h3'),
    bullets: (items: string[]) => items.forEach((item) => add(item, 'normal', { listItem: 'bullet', level: 1 })),
  };
}

/** One paragraph per blank-line-separated chunk. Single line breaks stay inside the paragraph. */
export function blocksFromText(text: string | undefined) {
  const out = builder();
  for (const paragraph of (text ?? '').split(/\n{2,}/)) out.paragraph(paragraph);
  return out.blocks;
}

/**
 * Same order and headings the website used to render the structured fields in. Listings without
 * a headline, highlights or argument only had free text in `body`.
 */
export function blocksFromLegacy(description: LegacyDescription | null | undefined) {
  const d = description ?? {};
  const structured = Boolean(d.headline || d.highlights?.length || d.whyText);
  if (!structured) return blocksFromText(d.body);

  const out = builder();
  if (d.headline) out.lead(d.headline);
  if (d.intro) out.paragraph(d.intro);
  if (d.highlights?.length) {
    out.heading('Destaques do Imóvel');
    out.bullets(d.highlights);
  }
  if (d.condominiumItems?.length) {
    out.heading(d.condominiumTitle || 'Condomínio');
    out.bullets(d.condominiumItems);
  }
  if (d.whyText) {
    if (d.whyTitle) out.heading(d.whyTitle);
    out.paragraph(d.whyText);
  }
  for (const paragraph of d.closing ?? []) out.paragraph(paragraph);
  return out.blocks;
}

/** Notices shown in small print after the description, one per line. */
export const notesFromList = (disclaimers: string[] | undefined) =>
  (disclaimers ?? []).map((line) => line.trim()).filter(Boolean).join('\n');
