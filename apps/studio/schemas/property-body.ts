import { BulbOutlineIcon } from '@sanity/icons/BulbOutline';
import { HomeIcon } from '@sanity/icons/Home';
import { LinkIcon } from '@sanity/icons/Link';
import { ThListIcon } from '@sanity/icons/ThList';
import { defineArrayMember, defineField } from 'sanity';
import { CurrencyInput } from '../components/CurrencyInput';
import { LeadStyle } from '../components/DescriptionStyles';
import { formatBrl } from '../lib/brl';

const CALLOUT_TONES = [
  { title: 'Destaque (vermelho)', value: 'highlight' },
  { title: 'Informação (azul)', value: 'info' },
];

/** The rich-text "Descrição do Imóvel". The website renders each piece in apps/web PropertyDescription. */
export const propertyBody = defineField({
  name: 'body',
  title: 'Descrição',
  description:
    'Texto da seção "Descrição do Imóvel". Use Subtítulo para separar partes (ex.: Destaques do Imóvel, Lazer do condomínio), listas para itens e os botões + para quadros e tabelas de valores.',
  type: 'array',
  group: 'content',
  of: [
    defineArrayMember({
      type: 'block',
      styles: [
        { title: 'Parágrafo', value: 'normal' },
        { title: 'Destaque', value: 'lead', component: LeadStyle },
        { title: 'Subtítulo', value: 'h3' },
      ],
      lists: [
        { title: 'Lista com ✓', value: 'bullet' },
        { title: 'Lista numerada', value: 'number' },
      ],
      marks: {
        decorators: [
          { title: 'Negrito', value: 'strong' },
          { title: 'Itálico', value: 'em' },
        ],
        annotations: [
          defineArrayMember({
            name: 'link',
            type: 'object',
            title: 'Link',
            icon: LinkIcon,
            fields: [
              defineField({
                name: 'href',
                title: 'Endereço',
                description: 'Ex.: https://…, /imoveis, mailto:… ou tel:…',
                type: 'url',
                validation: (r) => r.required().uri({ scheme: ['http', 'https', 'mailto', 'tel'], allowRelative: true }),
              }),
            ],
          }),
          defineArrayMember({
            name: 'propertyLink',
            type: 'object',
            title: 'Link para imóvel',
            icon: HomeIcon,
            fields: [defineField({ name: 'property', title: 'Imóvel', type: 'reference', to: [{ type: 'property' }], validation: (r) => r.required() })],
          }),
        ],
      },
    }),
    defineArrayMember({
      name: 'callout',
      type: 'object',
      title: 'Quadro de destaque',
      icon: BulbOutlineIcon,
      fields: [
        defineField({ name: 'title', title: 'Título', description: 'Opcional. Ex.: Aceita permuta', type: 'string' }),
        defineField({ name: 'text', title: 'Texto', type: 'text', rows: 3, validation: (r) => r.required() }),
        defineField({ name: 'tone', title: 'Cor', type: 'string', options: { list: CALLOUT_TONES, layout: 'radio', direction: 'horizontal' }, initialValue: 'highlight' }),
      ],
      preview: {
        select: { title: 'title', text: 'text', tone: 'tone' },
        prepare: ({ title, text, tone }) => ({
          title: title || text || 'Quadro de destaque',
          subtitle: `Quadro · ${CALLOUT_TONES.find((option) => option.value === tone)?.title ?? 'Destaque'}`,
          media: BulbOutlineIcon,
        }),
      },
    }),
    defineArrayMember({
      name: 'unitTable',
      type: 'object',
      title: 'Tabela de unidades e valores',
      icon: ThListIcon,
      description: 'Para lançamentos e empreendimentos com mais de uma planta.',
      fields: [
        defineField({ name: 'title', title: 'Título', type: 'string', initialValue: 'Unidades e valores' }),
        defineField({
          name: 'rows',
          title: 'Unidades',
          type: 'array',
          validation: (r) => r.min(1),
          of: [
            defineArrayMember({
              name: 'unitRow',
              type: 'object',
              fields: [
                defineField({ name: 'label', title: 'Unidade', description: 'Ex.: 2 quartos (1 suíte), 1 vaga', type: 'string', validation: (r) => r.required() }),
                defineField({ name: 'area', title: 'Área (m²)', type: 'number', validation: (r) => r.min(0) }),
                defineField({ name: 'price', title: 'Valor', description: 'Em branco: "Sob consulta".', type: 'number', components: { input: CurrencyInput }, validation: (r) => r.min(0) }),
              ],
              preview: {
                select: { label: 'label', area: 'area', price: 'price' },
                prepare: ({ label, area, price }) => ({
                  title: label,
                  subtitle: [area && `${area} m²`, typeof price === 'number' ? `R$ ${formatBrl(price)}` : 'Sob consulta'].filter(Boolean).join(' · '),
                }),
              },
            }),
          ],
        }),
        defineField({ name: 'note', title: 'Observação', description: 'Ex.: Valores sujeitos a alteração pela construtora.', type: 'string' }),
      ],
      preview: {
        select: { title: 'title', rows: 'rows' },
        prepare: ({ title, rows }) => ({ title: title || 'Unidades e valores', subtitle: `Tabela · ${rows?.length ?? 0} unidade(s)`, media: ThListIcon }),
      },
    }),
  ],
});
