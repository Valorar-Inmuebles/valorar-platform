/** Platform permission keys — V1 fixed; V2 will load from DB. */
export const PERMISSIONS = [
  'property.read',
  'property.create',
  'property.update.own',
  'property.update.any',
  'property.delete',
  'property.permanent_delete',
  'property.publish',
  'listing.manage',
  'development.read',
  'development.create',
  'development.update',
  'development.delete',
  'user.read',
  'user.create',
  'user.update',
  'organization.update',
  'dashboard.view',
  'rental.read',
  'rental.contract.create',
  'rental.contract.update',
  'rental.contract.end',
  'rental.contract.renew',
  'rental.contact.manage',
  'rental.obligation.manage',
  'rental.fulfillment.manage',
  'rental.reminder.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
