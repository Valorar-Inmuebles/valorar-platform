import { BadRequestException } from '@nestjs/common';
import { validateDevelopmentCatalogSelection } from './catalog-assignment';

jest.mock('../constants/development-feature-categories', () => ({
  isDevelopmentFeatureCategory: (category: string) =>
    ['GENERAL', 'SERVICE', 'AMENITY'].includes(category),
}));

type Feature = Parameters<
  typeof validateDevelopmentCatalogSelection
>[0][number];
function feature(id: string, overrides: Partial<Feature> = {}): Feature {
  return {
    id,
    slug: id,
    category: 'ROOM',
    isActive: true,
    ruleState: 'LEGACY',
    group: null,
    optionSet: null,
    optionSetId: null,
    applicability: [],
    ...overrides,
  } as Feature;
}

describe('Development G2 feature assignment', () => {
  it('keeps incompatible/inactive historical assignments without changing their values', () => {
    expect(() =>
      validateDevelopmentCatalogSelection(
        [feature('historic', { isActive: false })],
        new Set(['historic']),
        'DEVELOPMENT',
      ),
    ).not.toThrow();
    expect(() =>
      validateDevelopmentCatalogSelection(
        [feature('historic', { isActive: false })],
        new Set(),
        'DEVELOPMENT',
      ),
    ).toThrow(BadRequestException);
  });
  it('applies the existing legacy category/slug constraints at the correct level', () => {
    expect(() =>
      validateDevelopmentCatalogSelection(
        [feature('living')],
        new Set(),
        'DEVELOPMENT',
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      validateDevelopmentCatalogSelection(
        [feature('living', { slug: 'living' })],
        new Set(),
        'DEVELOPMENT_TYPOLOGY',
      ),
    ).not.toThrow();
    expect(() =>
      validateDevelopmentCatalogSelection(
        [feature('unlisted')],
        new Set(),
        'DEVELOPMENT_TYPOLOGY',
      ),
    ).toThrow(BadRequestException);
  });
  it('uses enforced context rules and rejects multiple choices in a SINGLE set', () => {
    const enforced = feature('one', {
      ruleState: 'ENFORCED',
      applicability: [
        { context: 'DEVELOPMENT', propertyType: null, isActive: true },
      ] as Feature['applicability'],
    });
    expect(() =>
      validateDevelopmentCatalogSelection([enforced], new Set(), 'DEVELOPMENT'),
    ).not.toThrow();
    expect(() =>
      validateDevelopmentCatalogSelection(
        [enforced],
        new Set(),
        'DEVELOPMENT_TYPOLOGY',
      ),
    ).toThrow(BadRequestException);
    const optionSet = {
      id: 'single',
      selectionMode: 'SINGLE',
    } as Feature['optionSet'];
    expect(() =>
      validateDevelopmentCatalogSelection(
        [
          feature('living', { optionSet, optionSetId: 'single' }),
          feature('comedor', { optionSet, optionSetId: 'single' }),
        ],
        new Set(),
        'DEVELOPMENT_TYPOLOGY',
      ),
    ).toThrow(BadRequestException);
  });
});
