import type { PrismaClient } from '../../../generated/prisma/client';
import { backfillPropertyGeoFks } from '../../../prisma/seed-utils/backfill-property-geo';

describe('backfillPropertyGeoFks ambiguous localities', () => {
  const country = { id: 'country', iso2: 'AR', search: 'argentina' };
  const province = {
    id: 'province',
    countryId: country.id,
    search: 'buenosaires',
  };
  const locality = (id: string, search: string) => ({
    id,
    provinceId: province.id,
    search,
  });

  async function run(
    city: string,
    neighborhood: string | null,
    existingId: string | null,
  ) {
    const update = jest.fn().mockResolvedValue({});
    const prisma = {
      property: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'property-1',
            country: 'AR',
            province: 'Buenos Aires',
            city,
            neighborhood,
            localityId: existingId,
          },
        ]),
        update,
      },
      country: { findMany: jest.fn().mockResolvedValue([country]) },
      province: { findMany: jest.fn().mockResolvedValue([province]) },
      locality: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            locality('candidate-1', 'sanisidro'),
            locality('candidate-2', 'sanisidro'),
            locality('unique', 'otra'),
          ]),
      },
      neighborhood: { findMany: jest.fn().mockResolvedValue([]) },
      $executeRaw: jest.fn().mockResolvedValue(1),
    } as unknown as PrismaClient;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = await backfillPropertyGeoFks(prisma);
      return {
        result,
        update,
        messages: warn.mock.calls.map(([message]) => message as string),
      };
    } finally {
      warn.mockRestore();
    }
  }

  it('does not choose a last candidate or fall back to a different name when city is ambiguous', async () => {
    const { result, update, messages } = await run('San Isidro', 'Otra', null);
    expect(update).not.toHaveBeenCalled();
    expect(result.localityAmbiguous).toBe(1);
    expect(result.localityMatched).toBe(0);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          'propertyId=property-1 provinceId=province field=city candidates=2',
        ),
      ]),
    );
  });

  it('retains existing links and records ambiguity when the neighborhood fallback has multiple candidates', async () => {
    const { result, update, messages } = await run(
      'Sin coincidencia',
      'San Isidro',
      'existing-locality',
    );
    expect(update).not.toHaveBeenCalled();
    expect(result.localityAmbiguous).toBe(1);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining('field=neighborhood candidates=2'),
      ]),
    );
  });
});
