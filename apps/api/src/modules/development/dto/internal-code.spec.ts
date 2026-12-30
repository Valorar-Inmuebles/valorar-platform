jest.mock('../../../../generated/prisma/client', () =>
  jest.requireActual<typeof import('../../../../generated/prisma/enums')>(
    '../../../../generated/prisma/enums',
  ),
);
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePropertyDto } from '../../property/dto/create-property.dto';
import { UpdatePropertyDto } from '../../property/dto/update-property.dto';
import { CreateDevelopmentDto } from './create-development.dto';
import { UpdateDevelopmentDto } from './update-development.dto';

describe('internal CRM code HTTP contracts', () => {
  const contracts: Array<new () => { internalCode?: string | null }> = [
    CreatePropertyDto,
    UpdatePropertyDto,
    CreateDevelopmentDto,
    UpdateDevelopmentDto,
  ];
  it.each(contracts)(
    '%p uppercases lowercase input, rejects invalid pasted characters and accepts an omitted code',
    async (Dto) => {
      const normalized = plainToInstance(Dto, { internalCode: 'ab_01-z.2' });
      expect(normalized.internalCode).toBe('AB_01-Z.2');
      expect(
        (await validate(normalized)).filter(
          (error) => error.property === 'internalCode',
        ),
      ).toHaveLength(0);
      for (const code of ['A B', 'Ñ', 'Á', '中文', 'A/B']) {
        const errors = await validate(
          plainToInstance(Dto, { internalCode: code }),
        );
        expect(errors.some((error) => error.property === 'internalCode')).toBe(
          true,
        );
      }
      expect(
        (await validate(plainToInstance(Dto, {}))).some(
          (error) => error.property === 'internalCode',
        ),
      ).toBe(false);
    },
  );
});
