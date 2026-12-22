import { defineArrayMember, defineField, defineType } from 'sanity';
import { PROPERTY_TYPE_LIST_TYPE } from '../lib/property-type';

/** Hidden single document behind the property Tipo field; edited only from that field, never listed in the desk. */
export const propertyTypeList = defineType({
  name: PROPERTY_TYPE_LIST_TYPE,
  title: 'Tipos de imóvel',
  type: 'document',
  fields: [defineField({ name: 'types', title: 'Tipos', type: 'array', of: [defineArrayMember({ type: 'string' })] })],
});
