/** Non-deployable local UAT: genuine HTTP/Development, new synthetic fixtures,
 * no passwords, no execution gate mock, all business writes blocked. */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import type { Request, Response, NextFunction } from 'express';
import { Pool } from 'pg';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { PropertyPermanentDeletionModule } from '../src/modules/property-permanent-deletion/property-permanent-deletion.module';
import { PropertyPermanentDeletionService } from '../src/modules/property-permanent-deletion/property-permanent-deletion.service';
import { PlatformTenantModule } from '../src/modules/platform-tenant/platform-tenant.module';
import { PropertyModule } from '../src/modules/property/property.module';
import { PropertyListingModule } from '../src/modules/property-listing/property-listing.module';
import { PropertyPriceModule } from '../src/modules/property-price/property-price.module';
import { PropertyFeatureModule } from '../src/modules/property-feature/property-feature.module';
import { PropertyFeatureAssignmentModule } from '../src/modules/property-feature-assignment/property-feature-assignment.module';
import { UserModule } from '../src/modules/user/user.module';
import { OrganizationModule } from '../src/modules/organization/organization.module';
import { GeoModule } from '../src/modules/geo/geo.module';
import { storageDigest } from '../src/modules/storage/property-storage.types';
import { localUatDurationMs } from './property-deletion-admin-uat-duration';

it('hosts E4 isolated UAT for up to 60 minutes; stop through the loopback harness', async () => {
  // Validate before opening a connection or creating synthetic fixtures.
  const durationMs = localUatDurationMs(process.env.E4_UAT_MINUTES);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let app: INestApplication | undefined;
  let prisma: PrismaService | undefined;
  const prefix = `e4-uat-${randomUUID()}`,
    tenantId = `${prefix}-tenant`;
  let su: ReturnType<AuthService['toAuthenticatedUser']> | undefined;
  try {
    expect(
      (
        await pool.query(
          "SELECT current_setting('neon.project_id') project,current_setting('neon.branch_id') branch,current_setting('neon.endpoint_id') endpoint,current_database() database",
        )
      ).rows,
    ).toEqual([
      {
        project: 'square-lab-71259415',
        branch: 'br-hidden-mud-ach3itrr',
        endpoint: 'ep-super-glade-ac3ywgv7',
        database: 'neondb',
      },
    ]);
    Object.assign(process.env, {
      STORAGE_ENDPOINT: 'https://storage.invalid',
      STORAGE_BUCKET: 'synthetic-only',
      STORAGE_PUBLIC_URL: 'https://storage.invalid',
      STORAGE_ACCESS_KEY_ID: 'synthetic',
      STORAGE_SECRET_ACCESS_KEY: 'synthetic',
    });
    const module = await Test.createTestingModule({
      imports: [
        PrismaModule,
        PropertyPermanentDeletionModule,
        PlatformTenantModule,
        PropertyModule,
        PropertyListingModule,
        PropertyPriceModule,
        PropertyFeatureModule,
        PropertyFeatureAssignmentModule,
        UserModule,
        OrganizationModule,
        GeoModule,
      ],
    }).compile();
    module.useLogger(false);
    app = module.createNestApplication({ logger: false });
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    prisma = module.get<PrismaService>(PrismaService);
    await prisma.$connect();
    await prisma.tenant.create({
      data: { id: tenantId, name: 'E4 UAT sintético', slug: tenantId },
    });
    const auth = module.get(AuthService);
    const sessions = new Map<string, string>();
    for (const role of [
      'SUPER_ADMIN',
      'TENANT_ADMIN',
      'MANAGER',
      'AGENT',
      'COLLABORATOR',
    ] as const) {
      const user = await prisma.user.create({
        data: {
          id: `${prefix}-${role}`,
          tenantId: role === 'SUPER_ADMIN' ? null : tenantId,
          role,
          email: `${prefix}-${role}@example.invalid`,
          name: `UAT ${role}`,
          firstName: 'UAT',
          lastName: role,
          passwordHash: 'not-a-login-credential',
        },
      });
      const actor = auth.toAuthenticatedUser(user);
      sessions.set(role, auth.signToken(actor));
      if (role === 'SUPER_ADMIN') su = actor;
    }
    for (const kind of ['archived', 'active', 'unknown', 'history']) {
      const id = `${prefix}-${kind}`;
      const root = await prisma.property.create({
        data: {
          id,
          tenantId,
          createdById: `${prefix}-TENANT_ADMIN`,
          title: `UAT ${kind} — Casa sintética`,
          internalCode: `UAT-${kind}`,
          slug: id,
          propertyType: 'HOUSE',
          city: 'Synthetic',
          isActive: kind === 'active',
        },
      });
      await prisma.propertyContractHistoryEvidence.create({
        data: {
          tenantId,
          propertyId: id,
          origin: 'VERIFIED_NEW_IDENTITY',
          coverageFrom: root.contractHistoryTrackedSince,
          evidenceRef: `synthetic:${id}`,
          evidenceDigest: storageDigest(id),
        },
      });
      if (kind === 'unknown')
        await prisma.propertyImage.create({
          data: {
            tenantId,
            propertyId: id,
            storageKey: `synthetic/${id}`,
            url: null,
          },
        });
      if (kind === 'history')
        await prisma.rentalContract.create({
          data: {
            tenantId,
            propertyId: id,
            internalNumber: 'ALQ-000001',
            status: 'ENDED',
            startsOn: new Date('2026-01-01'),
            propertyAddressSnapshot: 'Synthetic UAT',
          },
        });
    }
    await prisma.propertyWebSite.create({
      data: {
        id: `prefix-site-${prefix}`,
        tenantId,
        origins: ['https://synthetic-e4.invalid'],
        deploymentId: 'synthetic-e4',
        credentialRef: 'PROPERTY_WEB_E4_SYNTHETIC',
      },
    });
    let finish!: () => void;
    const stopped = new Promise<void>((resolve) => {
      finish = resolve;
    });
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path === '/__uat/stop') {
        res.send('UAT cerrado');
        finish();
        return;
      }
      if (req.path.startsWith('/__uat/session/')) {
        const role = req.path.split('/').at(-1)!;
        const token = sessions.get(role);
        if (!token) {
          res.status(404).end();
          return;
        }
        res.cookie('access_token', token, { httpOnly: true, sameSite: 'lax' });
        const kind =
          typeof req.query.kind === 'string' &&
          ['archived', 'active', 'unknown', 'history'].includes(req.query.kind)
            ? req.query.kind
            : 'archived';
        res.redirect(
          `http://127.0.0.1:3101/${role === 'SUPER_ADMIN' ? `plataforma/tenants/${tenantId}` : `propiedades/${prefix}-${kind}`}`,
        );
        return;
      }
      if (
        req.method !== 'GET' &&
        !(
          req.method === 'PATCH' &&
          req.path ===
            `/platform/tenants/${tenantId}/property-permanent-deletion`
        )
      ) {
        res.status(403).json({
          message:
            'El harness UAT sólo permite cambiar la capacidad del tenant sintético.',
        });
        return;
      }
      next();
    });
    await app.listen(3102, '127.0.0.1');
    console.info(
      `E4 UAT listo: http://127.0.0.1:3102/__uat/session/SUPER_ADMIN | tenant=${tenantId} | cierre automático en ${durationMs / 60_000} minutos; cierre manual: http://127.0.0.1:3102/__uat/stop`,
    );
    const timer = setTimeout(finish, durationMs);
    await stopped;
    clearTimeout(timer);
  } finally {
    if (prisma && su) {
      const service = app!.get(PropertyPermanentDeletionService);
      const config = await service.getConfiguration(tenantId, su);
      if (config.enabled)
        await service.configure(tenantId, su, {
          enabled: false,
          expectedVersion: config.version,
        });
      await prisma.user.updateMany({
        where: { id: { startsWith: prefix } },
        data: { isActive: false },
      });
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { status: 'SUSPENDED' },
      });
      console.info(`E4 UAT fixtures conservados y deshabilitados: ${prefix}`);
    }
    if (app) await app.close();
    await pool.end();
  }
});
