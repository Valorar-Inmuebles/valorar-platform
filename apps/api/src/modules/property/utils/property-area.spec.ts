jest.mock('../../../../generated/prisma/client', () => ({
  Prisma: {
    Decimal: jest.requireActual<typeof import('@prisma/client/runtime/client')>(
      '@prisma/client/runtime/client',
    ).Decimal,
  },
  PropertyAreaUnit: { M2: 'M2', HA: 'HA' },
  PropertyType: { FIELD: 'FIELD', LAND: 'LAND', HOUSE: 'HOUSE' },
}));

import { BadRequestException } from '@nestjs/common';
import {
  PropertyAreaUnit,
  PropertyType,
} from '../../../../generated/prisma/client';
import { resolveTotalArea } from './property-area';

describe('explicit total-area unit conversion', () => {
  it('retains six hectare decimals exactly and distinguishes an unclassified legacy value', () => {
    const converted = resolveTotalArea(
      { totalAreaHa: '99999999.999999' },
      PropertyType.FIELD,
    );
    expect(converted.totalArea?.toString()).toBe('999999999999.99');
    expect(converted.totalAreaUnit).toBe(PropertyAreaUnit.HA);
    expect(resolveTotalArea({}, PropertyType.FIELD)).toEqual({});
    expect(resolveTotalArea({ totalArea: null }, PropertyType.FIELD)).toEqual({
      totalArea: null,
      totalAreaUnit: null,
    });
    expect(resolveTotalArea({ totalArea: 0 }, PropertyType.LAND)).toEqual({
      totalArea: 0,
      totalAreaUnit: PropertyAreaUnit.M2,
    });
  });

  it('rejects mixed units, non-FIELD hectares and orphan unit metadata', () => {
    expect(() =>
      resolveTotalArea({ totalAreaHa: '1', totalArea: 1 }, PropertyType.FIELD),
    ).toThrow(BadRequestException);
    expect(() =>
      resolveTotalArea({ totalAreaHa: '1' }, PropertyType.HOUSE),
    ).toThrow(BadRequestException);
    expect(() =>
      resolveTotalArea(
        { totalAreaUnit: PropertyAreaUnit.HA },
        PropertyType.FIELD,
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      resolveTotalArea(
        { totalAreaUnit: PropertyAreaUnit.M2 },
        PropertyType.FIELD,
      ),
    ).toThrow(BadRequestException);
  });
});
