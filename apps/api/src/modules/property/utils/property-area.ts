import { BadRequestException } from '@nestjs/common';
import {
  Prisma,
  PropertyAreaUnit,
  PropertyType,
} from '../../../../generated/prisma/client';
import type { CreatePropertyDto } from '../dto/create-property.dto';

type AreaInput = Pick<
  CreatePropertyDto,
  'totalArea' | 'totalAreaHa' | 'totalAreaUnit'
>;

/** Converts only an explicitly supplied unit; never derives an area from other fields. */
export function resolveTotalArea(
  input: AreaInput,
  currentType: PropertyType,
): {
  totalArea?: Prisma.Decimal | number | null;
  totalAreaUnit?: PropertyAreaUnit | null;
} {
  const { totalArea, totalAreaHa, totalAreaUnit } = input;
  if (totalAreaHa === null) {
    if (totalArea !== undefined)
      throw new BadRequestException('Enviá una sola superficie total.');
    return { totalArea: null, totalAreaUnit: null };
  }
  if (totalAreaHa !== undefined && totalAreaHa !== null) {
    if (
      currentType !== PropertyType.FIELD ||
      totalArea !== undefined ||
      (totalAreaUnit !== undefined && totalAreaUnit !== PropertyAreaUnit.HA)
    ) {
      throw new BadRequestException(
        'Las hectáreas sólo se admiten en Campo y no se combinan con m².',
      );
    }
    // Decimal string arithmetic preserves all six hectare digits as hundredths of a m².
    const squareMetres = new Prisma.Decimal(totalAreaHa).mul(10000);
    if (squareMetres.greaterThan('999999999999.99'))
      throw new BadRequestException('La superficie excede el rango permitido.');
    return { totalArea: squareMetres, totalAreaUnit: PropertyAreaUnit.HA };
  }
  if (totalAreaUnit === PropertyAreaUnit.HA)
    throw new BadRequestException(
      'Para registrar hectáreas, enviá totalAreaHa.',
    );
  if (
    totalArea !== undefined &&
    totalArea !== null &&
    totalArea > 999999999999.99
  )
    throw new BadRequestException('La superficie excede el rango permitido.');
  if (totalArea === null) return { totalArea: null, totalAreaUnit: null };
  if (totalArea !== undefined)
    return { totalArea, totalAreaUnit: PropertyAreaUnit.M2 };
  if (totalAreaUnit !== undefined)
    throw new BadRequestException(
      'La unidad sólo se registra al informar la superficie.',
    );
  return {};
}
