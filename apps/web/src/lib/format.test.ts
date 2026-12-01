import { describe, expect, it } from 'vitest';
import { condominiumName, propertyHeading } from './format';

describe('condominiumName', () => {
  it('softens names typed in capitals but keeps short acronyms and mixed case', () => {
    expect(condominiumName({ condominium: 'ALBA BOULEVARD', neighborhood: 'Jockey de Itaparica' })).toBe('Alba Boulevard');
    expect(condominiumName({ condominium: 'CATAMARÃ', neighborhood: 'Praia da Costa' })).toBe('Catamarã');
    expect(condominiumName({ condominium: 'RZ 25 RESIDENCIAL CLUB', neighborhood: 'Jardim Camburi' })).toBe('RZ 25 Residencial Club');
    expect(condominiumName({ condominium: 'iU-05', neighborhood: 'Jardim da Penha' })).toBe('iU-05');
    expect(condominiumName({ condominium: 'Ed. Liverpool', neighborhood: 'Itapuã' })).toBe('Ed. Liverpool');
  });

  it('replaces the importer underscore separator', () => {
    expect(condominiumName({ condominium: 'Alphaville Jacuhy _ Residencial 1', neighborhood: 'Alphaville Jacuhy' })).toBe('Alphaville Jacuhy – Residencial 1');
  });

  it('drops a missing name or one that only repeats the neighborhood', () => {
    expect(condominiumName({ neighborhood: 'Itapuã' })).toBeUndefined();
    expect(condominiumName({ condominium: '  ', neighborhood: 'Itapuã' })).toBeUndefined();
    expect(condominiumName({ condominium: 'Arquipélago Manguinhos', neighborhood: 'Arquipelago Manguinhos' })).toBeUndefined();
  });
});

describe('propertyHeading', () => {
  it('leads with the building when there is one', () => {
    expect(propertyHeading({ type: 'Apartamento', neighborhood: 'Itapuã', city: 'Vila Velha', condominium: 'Ed. Liverpool' })).toBe(
      'Ed. Liverpool: Apartamento em Itapuã, Vila Velha',
    );
    expect(propertyHeading({ type: 'Casa', neighborhood: 'Fradinhos', city: 'Vitória' })).toBe('Casa em Fradinhos, Vitória');
    expect(propertyHeading({ type: 'Terreno', neighborhood: '', city: 'Serra' })).toBe('Terreno em Serra');
  });
});
