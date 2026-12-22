import { defineField, defineType, type PreviewProps } from 'sanity';

// Neighborhoods have no image; `icon: false` drops the empty placeholder square so only the name and city show.
const TextOnlyPreview = (props: PreviewProps) => props.renderDefault({ ...props, icon: false } as PreviewProps);

export const neighborhood = defineType({
  name: 'neighborhood',
  title: 'Bairro',
  type: 'document',
  fields: [
    defineField({ name: 'name', title: 'Nome', type: 'string', validation: (r) => r.required() }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      options: { source: 'name' },
      validation: (r) => r.required(),
    }),
    defineField({ name: 'city', title: 'Cidade', type: 'string', validation: (r) => r.required() }),
    defineField({ name: 'state', title: 'Estado', type: 'string', initialValue: 'ES', validation: (r) => r.required().length(2) }),
    defineField({
      name: 'description',
      title: 'Sobre o bairro',
      description: 'Texto mostrado abaixo dos imóveis na página do bairro. Separe os parágrafos com uma linha em branco.',
      type: 'text',
      rows: 8,
    }),
  ],
  preview: { select: { title: 'name', subtitle: 'city' } },
  components: { preview: TextOnlyPreview },
});
