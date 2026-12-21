import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PropertyDescription } from './PropertyDescription';

const block = (key: string, text: string, extra: Record<string, unknown> = {}, markDefs: unknown[] = [], marks: string[] = []) => ({
  _type: 'block',
  _key: key,
  style: 'normal',
  markDefs,
  ...extra,
  children: [{ _type: 'span', _key: `${key}s`, text, marks }],
});

const render = (blocks: unknown[], notes: string[] = []) =>
  renderToStaticMarkup(createElement(PropertyDescription, { blocks: blocks as never, notes }));

describe('PropertyDescription', () => {
  it('renders the lead, subtitles, check lists and notes', () => {
    const html = render(
      [block('a', 'Oportunidade', { style: 'lead' }), block('b', 'Destaques', { style: 'h3' }), block('c', 'Varanda', { listItem: 'bullet', level: 1 })],
      ['Valores sujeitos a alteração.'],
    );
    expect(html).toContain('<p class="mt-4 text-lg font-medium whitespace-pre-line">Oportunidade</p>');
    expect(html).toContain('<h3 class="mt-7 text-xl font-bold">Destaques</h3>');
    expect(html).toMatch(/<li class="flex items-start gap-2.5"><svg[^>]*>.*<\/svg><span>Varanda<\/span><\/li>/);
    expect(html).toContain('Valores sujeitos a alteração.');
  });

  it('links external URLs in a new tab, listings internally, and drops links to unlisted listings', () => {
    const html = render([
      block('a', 'site', {}, [{ _key: 'l', _type: 'link', href: 'https://exemplo.com' }], ['l']),
      block('b', 'outro imóvel', {}, [{ _key: 'p', _type: 'propertyLink', href: '/imovel/1170/apartamento' }], ['p']),
      block('c', 'vendido', {}, [{ _key: 'x', _type: 'propertyLink', href: null }], ['x']),
    ]);
    expect(html).toContain('href="https://exemplo.com" class="font-medium text-brand underline underline-offset-2" target="_blank" rel="noreferrer">site</a>');
    expect(html).toContain('href="/imovel/1170/apartamento"');
    expect(html).toContain('<p class="mt-4 whitespace-pre-line">vendido</p>');
  });

  it('renders callouts and unit tables with Brazilian prices', () => {
    const html = render([
      { _type: 'callout', _key: 'c', title: 'Aceita permuta', text: 'Consulte condições.', tone: 'info' },
      {
        _type: 'unitTable',
        _key: 't',
        title: 'Unidades e valores',
        note: 'Valores da construtora.',
        rows: [
          { _key: 'r1', label: '2 quartos', area: 68, price: 1110686.29 },
          { _key: 'r2', label: '3 quartos' },
        ],
      },
    ]);
    expect(html).toContain('border-navy bg-mist');
    expect(html).toContain('<p class="font-bold">Aceita permuta</p>');
    expect(html).toContain('68 m²');
    expect(html.replace(/\u00a0/g, ' ')).toContain('R$ 1.110.686');
    expect(html).toContain('Sob consulta');
    expect(html).toContain('Valores da construtora.');
  });
});
