import { Equals, Matches } from 'class-validator';

/** The confirmation is not a grant: the engine rechecks eligibility under locks. */
export class PropertyDeletionConfirmationDto {
  @Equals('ELIMINAR')
  confirmation!: string;
}

export class PropertyDeletionRequestDto extends PropertyDeletionConfirmationDto {
  @Matches(/^[a-zA-Z0-9_-]{16,128}$/)
  idempotencyKey!: string;
}
