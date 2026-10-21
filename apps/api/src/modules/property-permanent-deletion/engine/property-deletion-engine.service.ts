import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  Prisma,
  PropertyDeletionError,
  PropertyDeletionOperation,
} from '../../../../generated/prisma/client';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type';
import { PropertyPermanentDeletionService } from '../property-permanent-deletion.service';
import {
  PropertyDeletionEngineRepository,
  deletionHash,
} from './property-deletion-engine.repository';
import {
  PropertyDeletionBlocked,
  deletionOperationSummary,
} from './property-deletion-engine.types';

const preparationTtlMs = 15 * 60 * 1000;

@Injectable()
export class PropertyDeletionEngineService {
  private readonly logger = new Logger(PropertyDeletionEngineService.name);

  constructor(
    private readonly repository: PropertyDeletionEngineRepository,
    private readonly authorization: PropertyPermanentDeletionService,
  ) {}

  async prepare(
    tenantId: string,
    propertyId: string,
    user: AuthenticatedUser,
    idempotencyKey: string,
  ) {
    this.assertIdentity(tenantId, user);
    if (!propertyId || !/^[a-zA-Z0-9_-]{16,128}$/.test(idempotencyKey ?? ''))
      throw new BadRequestException('Identificadores de operación inválidos.');
    const keyHash = deletionHash(idempotencyKey);
    const requestHash = deletionHash(
      JSON.stringify({ version: 1, propertyId, actorId: user.id }),
    );
    try {
      const operation = await this.repository.withLocks(
        tenantId,
        user.id,
        propertyId,
        async (tx) => {
          await this.assertContext(tx, tenantId, user);
          const existing = await this.repository.findByKey(
            tx,
            tenantId,
            keyHash,
          );
          if (existing) {
            if (existing.requestHash !== requestHash)
              throw new PropertyDeletionBlocked('CONFLICT');
            await this.repository.event(
              tx,
              tenantId,
              user.id,
              'REPLAYED',
              existing.id,
            );
            return existing;
          }
          await this.assertEligible(tx, tenantId, propertyId, user);
          const active = await this.repository.findActive(
            tx,
            tenantId,
            propertyId,
          );
          const now = new Date();
          if (active) {
            if (active.dbDeletedAt || active.expiresAt > now)
              throw new PropertyDeletionBlocked('CONFLICT');
            await this.abortInTransaction(tx, active, user.id, 'EXPIRED');
          }
          const captured = await this.repository.captureManifest(
            tx,
            tenantId,
            propertyId,
          );
          const created = await this.repository.createPrepared(
            tx,
            {
              tenantId,
              propertyId,
              actorUserId: user.id,
              idempotencyKeyHash: keyHash,
              requestHash,
              expiresAt: new Date(now.getTime() + preparationTtlMs),
            },
            captured,
          );
          await this.repository.event(
            tx,
            tenantId,
            user.id,
            'PREPARED',
            created.id,
          );
          return created;
        },
      );
      return deletionOperationSummary(operation);
    } catch (error) {
      await this.auditRejection(tenantId, user.id, this.errorCode(error));
      throw this.sanitize(error);
    }
  }

  async get(tenantId: string, operationId: string, user: AuthenticatedUser) {
    const operation = await this.authorizedOperation(
      tenantId,
      operationId,
      user,
    );
    return deletionOperationSummary(operation);
  }

  /** Informative, no marker/operation/event writes and no external calls. */
  async review(tenantId: string, propertyId: string, user: AuthenticatedUser) {
    this.assertIdentity(tenantId, user);
    return this.repository.withLocks(
      tenantId,
      user.id,
      propertyId,
      async (tx) => {
        const eligibility = await this.authorization.getEligibility(
          propertyId,
          tenantId,
          user,
          tx,
        );
        const reasons: string[] = [...eligibility.reasons];
        const check = async (work: () => Promise<unknown>) => {
          try {
            return await work();
          } catch (error) {
            if (error instanceof PropertyDeletionBlocked) {
              reasons.push(error.code);
              return null;
            }
            throw error;
          }
        };
        await check(() =>
          this.repository.assertContractHistoryClear(tx, tenantId, propertyId),
        );
        let counts: {
          images: number;
          listings: number;
          prices: number;
          retainedResources: number;
          ownedResources: number;
        } | null = null;
        await check(async () => {
          const { manifest: m } = await this.repository.captureManifest(
            tx,
            tenantId,
            propertyId,
          );
          counts = {
            images: m.imageIds.length,
            listings: m.listingIds.length,
            prices: m.priceIds.length,
            retainedResources: m.resources.filter(
              (r) => r.allowedAction === 'RETAIN',
            ).length,
            ownedResources: m.resources.filter(
              (r) => r.allowedAction === 'DELETE_AFTER_DB_COMMIT',
            ).length,
          };
        });
        const context = await this.repository.reviewContext(
          tx,
          tenantId,
          propertyId,
        );
        if (context.property?.pendingDeletionOperationId)
          reasons.push('OPERATION_PENDING');
        if (
          context.identities.length > 1000 ||
          !context.identities.some(
            (r) =>
              r.kind === 'PROPERTY_ID' &&
              r.identityValue === propertyId &&
              r.state === 'ACTIVE',
          ) ||
          !context.identities.some(
            (r) =>
              r.kind === 'SLUG' &&
              r.identityValue === context.property?.slug &&
              r.state === 'ACTIVE',
          ) ||
          context.identities.some((r) => r.state !== 'ACTIVE')
        )
          reasons.push('IDENTITY_UNVERIFIED');
        if (!context.siteCount || context.siteCount > 100)
          reasons.push('WEB_UNVERIFIED');
        return {
          propertyId,
          eligible: reasons.length === 0,
          capabilityEnabled: !reasons.includes('CAPABILITY_DISABLED'),
          reasons: [...new Set(reasons)],
          executionAvailable: false as const,
          executionBlock: 'E3_NOT_READY' as const,
          counts,
          latestOperation: context.latestOperation
            ? deletionOperationSummary(context.latestOperation)
            : null,
        };
      },
    );
  }

  /** E2 fixed barrier rejects before physical deletion, including HTTP callers. */
  async execute(
    tenantId: string,
    operationId: string,
    user: AuthenticatedUser,
  ) {
    const operation = await this.authorizedOperation(
      tenantId,
      operationId,
      user,
    );
    let attempted: PropertyDeletionOperation | null = null;
    try {
      const result = await this.repository.withLocks(
        tenantId,
        user.id,
        operation.propertyId,
        async (tx) => {
          await this.assertContext(tx, tenantId, user);
          const current = await this.repository.lockOperation(
            tx,
            tenantId,
            operationId,
          );
          if (!current) throw new NotFoundException();
          if (current.actorUserId !== user.id) throw new ForbiddenException();
          // A repeated request after a confirmed commit never executes DELETE again.
          if (current.dbDeletedAt) {
            await this.repository.event(
              tx,
              tenantId,
              user.id,
              'REPLAYED',
              current.id,
            );
            return current;
          }
          if (current.state !== 'PREPARED')
            throw new PropertyDeletionBlocked('CONFLICT');
          attempted = current;
          if (current.expiresAt <= new Date())
            throw new PropertyDeletionBlocked('EXPIRED');
          await this.assertEligible(tx, tenantId, current.propertyId, user);
          await this.assertManifest(tx, current);
          return this.repository.commitDeletion(
            tx,
            tenantId,
            current.id,
            current.propertyId,
            user.id,
            new Date(),
          );
        },
      );
      return deletionOperationSummary(result);
    } catch (error) {
      const code = this.errorCode(error);
      if (attempted)
        await this.recordExecutionFailure(attempted, user.id, code);
      else await this.auditRejection(tenantId, user.id, code);
      throw this.sanitize(error);
    }
  }

  async retry(tenantId: string, operationId: string, user: AuthenticatedUser) {
    const operation = await this.authorizedOperation(
      tenantId,
      operationId,
      user,
    );
    try {
      const result = await this.repository.withLocks(
        tenantId,
        user.id,
        operation.propertyId,
        async (tx) => {
          await this.assertContext(tx, tenantId, user);
          const current = await this.repository.lockOperation(
            tx,
            tenantId,
            operationId,
          );
          if (!current || current.actorUserId !== user.id)
            throw new ForbiddenException();
          if (
            current.dbDeletedAt ||
            current.state !== 'FAILED' ||
            current.errorCode !== 'TRANSACTION_FAILED' ||
            current.attemptCount >= 5 ||
            (current.nextAttemptAt && current.nextAttemptAt > new Date())
          )
            throw new PropertyDeletionBlocked('CONFLICT');
          await this.assertEligible(tx, tenantId, current.propertyId, user);
          await this.assertManifest(tx, current);
          const updated = await this.repository.updateOperation(
            tx,
            tenantId,
            operationId,
            {
              state: 'PREPARED',
              errorCode: null,
              nextAttemptAt: null,
              expiresAt: new Date(Date.now() + preparationTtlMs),
            },
          );
          await this.repository.event(
            tx,
            tenantId,
            user.id,
            'RETRIED',
            operationId,
          );
          return updated;
        },
      );
      return deletionOperationSummary(result);
    } catch (error) {
      await this.auditRejection(tenantId, user.id, this.errorCode(error));
      throw this.sanitize(error);
    }
  }

  async abort(tenantId: string, operationId: string, user: AuthenticatedUser) {
    const operation = await this.authorizedOperation(
      tenantId,
      operationId,
      user,
    );
    const result = await this.repository.withLocks(
      tenantId,
      user.id,
      operation.propertyId,
      async (tx) => {
        await this.assertContext(tx, tenantId, user, false);
        const current = await this.repository.lockOperation(
          tx,
          tenantId,
          operationId,
        );
        if (!current) throw new NotFoundException();
        return this.abortInTransaction(tx, current, user.id);
      },
    );
    return deletionOperationSummary(result);
  }

  /** Technical recovery releases expired pre-DB locks, including after revocation.
   * No HTTP/CLI/worker exposure in E2. It can only abort, never delete or send.
   */
  async recoverExpired(tenantId: string, limit = 25) {
    if (!tenantId || !Number.isInteger(limit) || limit < 1 || limit > 100)
      throw new BadRequestException();
    return this.repository.recoverExpired(
      tenantId,
      limit,
      async (tx, operation) => {
        return this.abortInTransaction(
          tx,
          operation,
          'system:property-deletion-recovery',
          'EXPIRED',
        );
      },
    );
  }

  private async authorizedOperation(
    tenantId: string,
    operationId: string,
    user: AuthenticatedUser,
  ) {
    try {
      this.assertIdentity(tenantId, user);
      const capability = await this.authorization.getEffectiveCapability(
        tenantId,
        user,
      );
      if (!capability.roleAllowed) throw new ForbiddenException();
      const operation = await this.repository.findOperation(
        tenantId,
        operationId,
      );
      if (!operation) throw new NotFoundException();
      return operation;
    } catch (error) {
      await this.auditRejection(tenantId, user?.id, this.errorCode(error));
      throw this.sanitize(error);
    }
  }

  private assertIdentity(tenantId: string, user: AuthenticatedUser) {
    if (!user?.id) throw new UnauthorizedException();
    if (!tenantId) throw new BadRequestException();
  }

  private async assertContext(
    tx: Prisma.TransactionClient,
    tenantId: string,
    user: AuthenticatedUser,
    requireEnabled = true,
  ) {
    const capability = await this.authorization.getEffectiveCapability(
      tenantId,
      user,
      tx,
    );
    if (!capability.roleAllowed) throw new ForbiddenException();
    if (requireEnabled && !capability.effective)
      throw new PropertyDeletionBlocked('CAPABILITY_DISABLED');
  }

  private async assertEligible(
    tx: Prisma.TransactionClient,
    tenantId: string,
    propertyId: string,
    user: AuthenticatedUser,
  ) {
    const eligibility = await this.authorization.getEligibility(
      propertyId,
      tenantId,
      user,
      tx,
    );
    if (!eligibility.eligible)
      throw new PropertyDeletionBlocked(
        eligibility.reasons[0] ?? 'CONTEXT_DENIED',
      );
    await this.repository.assertContractHistoryClear(tx, tenantId, propertyId);
  }

  private async assertManifest(
    tx: Prisma.TransactionClient,
    operation: PropertyDeletionOperation,
  ) {
    const property = await this.repository.findMarker(
      tx,
      operation.tenantId,
      operation.propertyId,
    );
    if (property?.pendingDeletionOperationId !== operation.id)
      throw new PropertyDeletionBlocked('CONFLICT');
    const captured = await this.repository.captureManifest(
      tx,
      operation.tenantId,
      operation.propertyId,
    );
    if (captured.manifestHash !== operation.manifestHash)
      throw new PropertyDeletionBlocked('INVALID_MANIFEST');
    await this.repository.assertPreparedResources(
      tx,
      operation.tenantId,
      operation.id,
      captured.manifest,
    );
  }

  private async abortInTransaction(
    tx: Prisma.TransactionClient,
    operation: PropertyDeletionOperation,
    actorId: string,
    errorCode?: PropertyDeletionError,
  ) {
    if (operation.state === 'ABORTED') return operation;
    if (
      operation.dbDeletedAt ||
      !['PREPARED', 'FAILED'].includes(operation.state)
    )
      throw new PropertyDeletionBlocked('CONFLICT');
    const updated = await this.repository.updateOperation(
      tx,
      operation.tenantId,
      operation.id,
      {
        state: 'ABORTED',
        errorCode: errorCode ?? null,
        nextAttemptAt: null,
      },
    );
    await this.repository.releaseMarker(
      tx,
      operation.tenantId,
      operation.propertyId,
      operation.id,
    );
    await this.repository.event(
      tx,
      operation.tenantId,
      actorId,
      'ABORTED',
      operation.id,
      errorCode,
    );
    return updated;
  }

  private async recordExecutionFailure(
    operation: PropertyDeletionOperation,
    actorId: string,
    code: PropertyDeletionError,
  ) {
    try {
      await this.repository.withLocks(
        operation.tenantId,
        actorId,
        operation.propertyId,
        async (tx) => {
          const current = await this.repository.lockOperation(
            tx,
            operation.tenantId,
            operation.id,
          );
          // Fencing also handles an unknown commit result: never overwrite DB_DELETED.
          if (!current) return;
          if (
            current.version !== operation.version ||
            current.dbDeletedAt ||
            current.state !== 'PREPARED'
          ) {
            await this.repository.event(
              tx,
              operation.tenantId,
              actorId,
              'REJECTED',
              operation.id,
              code,
            );
            return;
          }
          const retryable = code === 'TRANSACTION_FAILED';
          await this.repository.updateOperation(
            tx,
            operation.tenantId,
            operation.id,
            {
              state: retryable ? 'FAILED' : 'PREPARED',
              errorCode: code,
              attemptCount: { increment: 1 },
              nextAttemptAt: retryable ? new Date(Date.now() + 1000) : null,
            },
          );
          await this.repository.event(
            tx,
            operation.tenantId,
            actorId,
            retryable ? 'FAILED' : 'EXECUTION_BLOCKED',
            operation.id,
            code,
          );
        },
      );
    } catch {
      this.logger.error({
        event: 'PROPERTY_DELETION_AUDIT_UNAVAILABLE',
        code: 'TRANSACTION_FAILED',
      });
    }
  }

  private errorCode(error: unknown): PropertyDeletionError {
    if (error instanceof PropertyDeletionBlocked) return error.code;
    if (error instanceof NotFoundException) return 'NOT_FOUND';
    if (error instanceof HttpException) return 'CONTEXT_DENIED';
    return 'TRANSACTION_FAILED';
  }

  private sanitize(error: unknown) {
    return error instanceof HttpException
      ? error
      : new PropertyDeletionBlocked('TRANSACTION_FAILED');
  }

  private async auditRejection(
    tenantId: string,
    actorId: string | undefined,
    code: PropertyDeletionError,
  ) {
    this.logger.warn({ event: 'PROPERTY_DELETION_REJECTED', code });
    if (!tenantId || !actorId) return;
    try {
      await this.repository.recordRejection(tenantId, actorId, code);
    } catch {
      this.logger.error({
        event: 'PROPERTY_DELETION_AUDIT_UNAVAILABLE',
        code: 'TRANSACTION_FAILED',
      });
    }
  }
}
