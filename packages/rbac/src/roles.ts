import type { Permission } from './permissions';

/** V1 platform roles — matches Prisma UserRole enum. */
export type PlatformRole =
  | 'SUPER_ADMIN'
  | 'TENANT_ADMIN'
  | 'MANAGER'
  | 'AGENT'
  | 'COLLABORATOR';

export const PLATFORM_ROLES: PlatformRole[] = [
  'SUPER_ADMIN',
  'TENANT_ADMIN',
  'MANAGER',
  'AGENT',
  'COLLABORATOR',
];

export const ROLE_LABELS: Record<PlatformRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  TENANT_ADMIN: 'Administrador',
  MANAGER: 'Manager',
  AGENT: 'Agente',
  COLLABORATOR: 'Colaborador',
};

export const ROLE_DESCRIPTIONS: Record<PlatformRole, string> = {
  SUPER_ADMIN: 'Acceso global a todos los tenants de la plataforma.',
  TENANT_ADMIN: 'Administración completa de la inmobiliaria.',
  MANAGER:
    'Gestión operativa de propiedades y equipo (sin configuración crítica).',
  AGENT: 'Operación sobre propiedades asignadas y propias.',
  COLLABORATOR: 'Consulta de propiedades asignadas; sin edición.',
};

/**
 * V1 fixed role → permission map.
 * V2: replace with DB-driven RolePermission assignments.
 */
export const ROLE_PERMISSIONS: Record<PlatformRole, readonly Permission[]> = {
  SUPER_ADMIN: [
    'property.read',
    'property.create',
    'property.update.own',
    'property.update.any',
    'property.delete',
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
  ],
  TENANT_ADMIN: [
    'property.permanent_delete',
    'property.read',
    'property.create',
    'property.update.own',
    'property.update.any',
    'property.delete',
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
  ],
  MANAGER: [
    'property.read',
    'property.create',
    'property.update.own',
    'property.update.any',
    'property.delete',
    'property.publish',
    'listing.manage',
    'development.read',
    'development.create',
    'development.update',
    'development.delete',
    'user.read',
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
  ],
  AGENT: [
    'property.read',
    'property.create',
    'property.update.own',
    'property.publish',
    'listing.manage',
    'development.read',
    'development.create',
    'development.update',
    'dashboard.view',
    'rental.read',
    'rental.contract.create',
    'rental.contract.update',
    'rental.contact.manage',
    'rental.obligation.manage',
    'rental.fulfillment.manage',
  ],
  COLLABORATOR: ['property.read', 'development.read', 'dashboard.view'],
};

export function getPermissionsForRole(
  role: PlatformRole,
): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(
  role: PlatformRole,
  permission: Permission,
): boolean {
  return getPermissionsForRole(role).includes(permission);
}

export function hasAnyPermission(
  role: PlatformRole,
  permissions: readonly Permission[],
): boolean {
  return permissions.some((permission) => hasPermission(role, permission));
}

export function hasAllPermissions(
  role: PlatformRole,
  permissions: readonly Permission[],
): boolean {
  return permissions.every((permission) => hasPermission(role, permission));
}

/** Roles assignable within a tenant (excludes platform SUPER_ADMIN). */
export const TENANT_ROLES: PlatformRole[] = [
  'TENANT_ADMIN',
  'MANAGER',
  'AGENT',
  'COLLABORATOR',
];

export function getVisibleRoles(viewerRole: PlatformRole): PlatformRole[] {
  if (viewerRole === 'SUPER_ADMIN') {
    return PLATFORM_ROLES;
  }

  return TENANT_ROLES;
}

/** Roles that always see all properties in a tenant (list/detail). */
export function roleViewsAllProperties(role: PlatformRole): boolean {
  return (
    role === 'SUPER_ADMIN' || role === 'TENANT_ADMIN' || role === 'MANAGER'
  );
}
