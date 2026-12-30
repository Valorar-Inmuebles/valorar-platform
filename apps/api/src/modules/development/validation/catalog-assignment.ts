import { BadRequestException } from '@nestjs/common';
import {
  PropertyFeature,
  PropertyFeatureApplicability,
  PropertyFeatureGroup,
  PropertyFeatureOptionSet,
} from '../../../../generated/prisma/client';
import { isDevelopmentFeatureCategory } from '../constants/development-feature-categories';
import { isAllowedTypologyFeatureSlug } from '../constants/typology-feature-slugs';

type Feature = PropertyFeature & {
  group: PropertyFeatureGroup | null;
  optionSet: PropertyFeatureOptionSet | null;
  applicability: PropertyFeatureApplicability[];
};

export function validateDevelopmentCatalogSelection(
  features: Feature[],
  previousIds: Set<string>,
  context: 'DEVELOPMENT' | 'DEVELOPMENT_TYPOLOGY',
) {
  for (const feature of features) {
    if (previousIds.has(feature.id)) continue; // Historical assignments remain editable/removable, not reclassified.
    if (
      !feature.isActive ||
      feature.group?.isActive === false ||
      feature.optionSet?.isActive === false
    )
      throw new BadRequestException(
        'La característica no está disponible para nuevas selecciones',
      );
    if (feature.ruleState === 'ENFORCED') {
      if (
        !feature.applicability.some(
          (row) =>
            row.isActive &&
            row.context === context &&
            row.propertyType === null,
        )
      )
        throw new BadRequestException(
          'La característica no aplica a este nivel',
        );
    } else if (
      context === 'DEVELOPMENT'
        ? !isDevelopmentFeatureCategory(feature.category)
        : feature.category !== 'ROOM' ||
          !isAllowedTypologyFeatureSlug(feature.slug)
    ) {
      throw new BadRequestException('La característica no aplica a este nivel');
    }
    if (
      feature.optionSet?.selectionMode === 'SINGLE' &&
      features.some(
        (other) =>
          other.id !== feature.id && other.optionSetId === feature.optionSetId,
      )
    )
      throw new BadRequestException(
        'Seleccioná una sola característica de este conjunto',
      );
  }
}
