import { defineArrayMember, defineField, defineType, getPublishedId } from 'sanity';
import { AutoImageDescriptionInput } from '../components/AutoImageDescriptionInput';
import { CepInput } from '../components/CepInput';
import { CodeInput } from '../components/CodeInput';
import { CurrencyInput } from '../components/CurrencyInput';
import { GalleryInput } from '../components/GalleryInput';
import { PropertySlugInput } from '../components/PropertySlugInput';
import { PropertyTypeInput } from '../components/PropertyTypeInput';
import { VideoInput } from '../components/VideoInput';
import { codeConflicts, nextPropertyCode, STUDIO_API_VERSION } from '../lib/property-code';
import { propertySlugSource, SLUG_MAX_LENGTH, SLUG_PATTERN } from '../lib/property-slug';
import { PROPERTY_TYPE_MAX_LENGTH } from '../lib/property-type';
import { propertyBody } from './property-body';
import { slugify } from './slug';

const count = (name: string, title: string) =>
  defineField({ name, title, type: 'number', group: 'specs', validation: (r) => r.integer().min(0) });

const imageWithAlt = (title: string) =>
  defineArrayMember({
    type: 'image',
    title,
    options: { hotspot: true },
    fields: [
      defineField({ name: 'alt', title: 'Descrição da foto', type: 'string', components: { input: AutoImageDescriptionInput }, validation: (r) => r.required() }),
      defineField({ name: 'watermark', title: 'Aplicar marca d’água', type: 'boolean', initialValue: false }),
    ],
  });

export const property = defineType({
  name: 'property',
  title: 'Imóvel',
  type: 'document',
  groups: [
    { name: 'main', title: 'Principal', default: true },
    { name: 'specs', title: 'Ficha técnica' },
    { name: 'media', title: 'Fotos e vídeos' },
    { name: 'content', title: 'Descrição' },
  ],
  fields: [
    defineField({
      name: 'available', title: 'Disponível', type: 'boolean', initialValue: true,
      group: ['main', 'specs', 'media', 'content'],
      description: 'Desative e publique para ocultar o imóvel do site e impedir sua indexação pelos buscadores.',
    }),
    defineField({
      name: 'code',
      title: 'Código',
      description: 'Preenchido com o próximo número após o último imóvel publicado. Faz parte do endereço da página (/imovel/<código>/…), então evite mudar depois de publicar.',
      type: 'string',
      group: 'main',
      components: { input: CodeInput },
      initialValue: async (_params, { getClient }) => nextPropertyCode(getClient({ apiVersion: STUDIO_API_VERSION })),
      validation: (r) => [
        r.required().custom(async (code, context) => {
          if (!code) return true;
          if (!/^\d+$/.test(code)) return 'Use apenas números.';
          const id = context.document?._id;
          if (!id) return true;
          const client = context.getClient({ apiVersion: STUDIO_API_VERSION });
          const conflicts = await codeConflicts(client, code, getPublishedId(id));
          return conflicts.published ? `Um imóvel publicado já usa o código ${code}. Próximo livre: ${await nextPropertyCode(client)}.` : true;
        }),
        r.custom(async (code, context) => {
          const id = context.document?._id;
          if (!code || !id) return true;
          const conflicts = await codeConflicts(context.getClient({ apiVersion: STUDIO_API_VERSION }), code, getPublishedId(id));
          return conflicts.draft ? `Outro rascunho também usa o código ${code}. O que for publicado depois precisa de outro código.` : true;
        }).warning(),
      ],
    }),
    defineField({
      name: 'type',
      title: 'Tipo',
      type: 'string',
      group: 'main',
      description: 'Escolha um tipo da lista ou digite um novo para adicioná-lo.',
      components: { input: PropertyTypeInput },
      validation: (r) => r.required().max(PROPERTY_TYPE_MAX_LENGTH),
    }),
    defineField({
      name: 'purpose',
      title: 'Finalidade',
      type: 'string',
      group: 'main',
      options: { list: ['Venda'] },
      initialValue: 'Venda',
      validation: (r) => r.required(),
    }),
    defineField({
      name: 'price',
      title: 'Valor',
      description: 'Digite o valor em reais. Deixe em branco para exibir "Preço sob consulta".',
      type: 'number',
      group: 'main',
      components: { input: CurrencyInput },
      validation: (r) => [r.min(0), r.max(200_000_000).warning('Valor acima de R$ 200 milhões. Confira os números.')],
    }),
    defineField({
      name: 'condoFee',
      title: 'Condomínio (por mês)',
      type: 'number',
      group: 'main',
      components: { input: CurrencyInput },
      validation: (r) => [r.min(0), r.max(100_000).warning('Condomínio acima de R$ 100 mil por mês. Confira os números.')],
    }),
    defineField({
      name: 'iptu',
      title: 'IPTU',
      type: 'number',
      group: 'main',
      components: { input: CurrencyInput },
      validation: (r) => [r.min(0), r.max(1_000_000).warning('IPTU acima de R$ 1 milhão. Confira os números.')],
    }),
    defineField({
      name: 'cep',
      title: 'CEP',
      description: 'Preenche o endereço e o bairro automaticamente. Também posiciona o mapa na página do imóvel.',
      type: 'string',
      group: 'main',
      components: { input: CepInput },
      validation: (r) => r.custom((cep) => (!cep || /^\d{5}-\d{3}$/.test(cep) ? true : 'Informe os 8 números do CEP, ex.: 29101-010.')),
    }),
    defineField({ name: 'address', title: 'Endereço', description: 'Rua e número, ex.: Rua Neves Armond, 210.', type: 'string', group: 'main' }),
    defineField({
      name: 'neighborhood',
      title: 'Bairro',
      description: 'Deixe em branco só quando o imóvel não tiver um bairro definido, e preencha a cidade abaixo.',
      type: 'reference',
      group: 'main',
      to: [{ type: 'neighborhood' }],
      validation: (r) => r.custom((value, context) => (value || (context.document as { city?: string } | undefined)?.city ? true : 'Informe o bairro ou a cidade.')),
    }),
    defineField({
      name: 'city',
      title: 'Cidade (sem bairro)',
      description: 'Usada apenas quando o imóvel não tem bairro.',
      type: 'string',
      group: 'main',
      hidden: ({ document }) => Boolean(document?.neighborhood),
    }),
    defineField({ name: 'condominium', title: 'Condomínio', description: 'Nome do edifício ou condomínio, se houver.', type: 'string', group: 'main' }),
    defineField({ name: 'inCondominium', title: 'Em condomínio', type: 'boolean', group: 'main' }),
    defineField({
      name: 'title',
      title: 'Título da página',
      description: 'Opcional. Sem título, a página usa "<Tipo> para Venda, <Cidade> / <UF>".',
      type: 'string',
      group: 'main',
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      group: 'main',
      description: 'Final do endereço da página. Gerado automaticamente a partir do tipo, dos quartos e do bairro até a primeira publicação. Endereços antigos redirecionam para o novo.',
      components: { input: PropertySlugInput },
      // The code is in the URL too (/imovel/<code>/<slug>), so two listings may share a slug.
      options: { source: propertySlugSource, slugify, maxLength: SLUG_MAX_LENGTH, isUnique: () => true },
      validation: (r) =>
        r.required().custom((slug) => {
          const current = slug?.current ?? '';
          if (!current) return 'Preencha o tipo e o bairro para gerar o slug, ou escreva um.';
          if (current.length > SLUG_MAX_LENGTH) return `Use no máximo ${SLUG_MAX_LENGTH} caracteres.`;
          if (!SLUG_PATTERN.test(current)) return `Use apenas letras minúsculas sem acento, números e hífens. Sugestão: "${slugify(current)}".`;
          return true;
        }),
    }),

    defineField({ name: 'area', title: 'Área útil (m²)', type: 'number', group: 'specs', validation: (r) => r.min(0) }),
    defineField({ name: 'builtArea', title: 'Área construída (m²)', type: 'number', group: 'specs', validation: (r) => r.min(0) }),
    defineField({ name: 'landArea', title: 'Área do terreno (m²)', type: 'number', group: 'specs', validation: (r) => r.min(0) }),
    count('bedrooms', 'Dormitórios'),
    count('suites', 'Suítes'),
    count('bathrooms', 'Banheiros'),
    count('parking', 'Vagas'),
    count('livingRooms', 'Salas'),

    defineField({
      name: 'coverImage',
      title: 'Foto de capa',
      description: 'Usada nos cartões e nos destaques. Segue a primeira foto da galeria até você enviar ou escolher outra aqui.',
      type: 'image',
      group: 'media',
      options: { hotspot: true },
      fields: [
        defineField({ name: 'alt', title: 'Descrição da foto', type: 'string', components: { input: AutoImageDescriptionInput }, validation: (r) => r.required() }),
        defineField({ name: 'watermark', title: 'Aplicar marca d’água', type: 'boolean', initialValue: false }),
        // The gallery photo this cover was copied from. While the cover still shows that photo, it follows the gallery.
        defineField({ name: 'galleryAsset', type: 'string', hidden: true }),
      ],
      validation: (r) => r.required(),
    }),
    // Do not give this member a custom name: existing imported photos have `_type: "image"`.
    defineField({
      name: 'gallery', title: 'Galeria', type: 'array', group: 'media',
      description: 'Fotos e vídeos na ordem em que aparecem no carrossel. Envie vários de uma vez e arraste para reorganizar.',
      components: { input: GalleryInput },
      of: [imageWithAlt('Foto'), defineArrayMember({
        type: 'file', name: 'galleryVideo', title: 'Vídeo',
        options: { accept: 'video/mp4,video/webm' },
        components: { input: VideoInput },
        fields: [
          defineField({ name: 'alt', title: 'Descrição do vídeo', type: 'string', initialValue: 'Vídeo do imóvel', validation: (r) => r.required() }),
          defineField({ name: 'poster', title: 'Capa do vídeo', type: 'image', readOnly: true, description: 'Gerada automaticamente a partir de um quadro do vídeo.' }),
          defineField({ name: 'posterFor', title: 'Vídeo da capa', type: 'string', hidden: true }),
        ],
        validation: (r) => r.required().custom((value) => value?.asset ? true : 'Envie o arquivo de vídeo.'),
      })],
    }),

    defineField({
      name: 'excerpt',
      title: 'Chamada',
      description: 'Uma ou duas frases para os cartões da listagem e os destaques da página inicial.',
      type: 'text',
      rows: 3,
      group: 'content',
      validation: (r) => r.max(220),
    }),
    defineField({
      name: 'summary',
      title: 'Resumo da ficha',
      description: 'Linha logo abaixo do título na página do imóvel. Ex.: 3 dormitórios, sendo 1 suíte, 2 vagas, área útil 120 m².',
      type: 'text',
      rows: 2,
      group: 'content',
    }),
    propertyBody,
    defineField({
      name: 'notes',
      title: 'Avisos',
      description: 'Letra pequena no fim da descrição, um aviso por linha. Ex.: O valor pode ser alterado sem aviso prévio.',
      type: 'text',
      rows: 3,
      group: 'content',
    }),
    // The old structured description, replaced by `body` and `notes`. Hidden and kept only until
    // `scripts/migrate-description.ts --unset-legacy` has run on both datasets; then delete it.
    defineField({
      name: 'description',
      title: 'Descrição (formato antigo)',
      type: 'object',
      hidden: true,
      readOnly: true,
      fields: [
        defineField({ name: 'body', type: 'text' }),
        defineField({ name: 'headline', type: 'string' }),
        defineField({ name: 'intro', type: 'text' }),
        defineField({ name: 'highlights', type: 'array', of: [defineArrayMember({ type: 'string' })] }),
        defineField({ name: 'condominiumTitle', type: 'string' }),
        defineField({ name: 'condominiumItems', type: 'array', of: [defineArrayMember({ type: 'string' })] }),
        defineField({ name: 'whyTitle', type: 'string' }),
        defineField({ name: 'whyText', type: 'text' }),
        defineField({ name: 'closing', type: 'array', of: [defineArrayMember({ type: 'text' })] }),
        defineField({ name: 'disclaimers', type: 'array', of: [defineArrayMember({ type: 'text' })] }),
      ],
    }),
    defineField({
      name: 'featureGroups',
      title: 'Características',
      description: 'Itens em grupos, exibidos como lista na página. Ex.: grupo "Lazer" com Piscina, Academia.',
      type: 'array',
      group: 'content',
      of: [
        defineArrayMember({
          type: 'object',
          name: 'featureGroup',
          fields: [
            defineField({ name: 'title', title: 'Grupo', type: 'string', validation: (r) => r.required() }),
            defineField({ name: 'items', title: 'Itens', type: 'array', of: [defineArrayMember({ type: 'string' })] }),
          ],
          preview: { select: { title: 'title' } },
        }),
      ],
    }),
    defineField({
      name: 'similar',
      title: 'Imóveis semelhantes',
      description: 'Até 6. Sem escolha, a página mostra outros imóveis do mesmo bairro.',
      type: 'array',
      group: 'content',
      of: [defineArrayMember({ type: 'reference', to: [{ type: 'property' }] })],
      validation: (r) => r.unique().max(6),
    }),
  ],
  orderings: [{ title: 'Mais recentes', name: 'codeDesc', by: [{ field: 'code', direction: 'desc' }] }],
  preview: {
    select: { type: 'type', neighborhood: 'neighborhood.name', city: 'city', code: 'code', media: 'coverImage', available: 'available' },
    prepare: ({ type, neighborhood, city, code, media, available }) => ({ title: `${type ?? 'Imóvel'} em ${neighborhood ?? city ?? '—'}`, subtitle: `${available === false ? 'Indisponível' : 'Disponível'} · ${code ? `Cód. ${code}` : 'Sem código'}`, media }),
  },
});
