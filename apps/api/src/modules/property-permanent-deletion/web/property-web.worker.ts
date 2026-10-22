import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type {
  Prisma,
  PropertyDeletionWebTask,
  PropertyWebSite,
} from '../../../../generated/prisma/client';
import { PropertyWebRepository } from './property-web.repository';
import { PropertyWebTransport, WebReply } from './property-web.transport';
import {
  publicProbePaths,
  RetirementPayload,
  webDigest,
  WebRetirementError,
} from './property-web.protocol';

@Injectable()
export class PropertyWebWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  constructor(
    private readonly repository: PropertyWebRepository,
    private readonly transport: PropertyWebTransport,
  ) {}
  onModuleInit() {
    if (process.env.PROPERTY_WEB_WORKER_ENABLED === 'true') {
      this.timer = setInterval(() => {
        void this.tick().catch(() => {});
      }, 10000);
      this.timer.unref();
    }
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  async tick(tenantId?: string, operationId?: string) {
    if (this.running) return;
    this.running = true;
    try {
      for (let i = 0; i < 10; i++) {
        const task = await this.repository.claim(tenantId, operationId);
        if (!task) break;
        await this.process(task);
      }
    } finally {
      this.running = false;
    }
  }
  async process(task: PropertyDeletionWebTask & { site: PropertyWebSite }) {
    try {
      if (!(await this.repository.authority(task)))
        throw new WebRetirementError('AUTHORITY');
      const secret = process.env[task.site.credentialRef];
      if (!secret || secret.length < 32)
        throw new WebRetirementError('CONFIGURATION');
      const payload = task.payload as unknown as RetirementPayload;
      const acknowledgements: Prisma.InputJsonValue[] = [];
      const probes: Prisma.InputJsonValue[] = [];
      for (const origin of task.site.origins) {
        if (!(await this.repository.heartbeat(task)))
          throw new WebRetirementError('LEASE_LOST');
        const reply = await this.transport.request(
          origin,
          '/api/internal/property-retirement',
          { payload, payloadDigest: task.payloadDigest },
          secret,
        );
        let ack: Record<string, unknown>;
        try {
          ack = JSON.parse(reply.body) as Record<string, unknown>;
        } catch {
          throw new WebRetirementError('ACK_INVALID');
        }
        if (
          reply.status !== 200 ||
          ack.taskId !== task.id ||
          ack.payloadDigest !== task.payloadDigest ||
          ack.siteId !== task.siteId ||
          ack.tenantId !== task.tenantId ||
          ack.revision !== task.revision ||
          ack.deploymentId !== task.site.deploymentId ||
          ack.outcome !== 'INVALIDATED'
        )
          throw new WebRetirementError('ACK_INVALID');
        acknowledgements.push({
          origin,
          taskId: task.id,
          payloadDigest: task.payloadDigest,
          revision: task.revision,
        });
        const paths = [
          ...publicProbePaths,
          ...task.retiredSlugs.flatMap((slug) =>
            [
              '',
              '?listingType=SALE',
              '?listingType=RENT',
              '?listingType=TEMPORARY_RENT',
            ].map(
              (query) => `/propiedades/${encodeURIComponent(slug)}${query}`,
            ),
          ),
        ];
        for (const path of paths) {
          if (!(await this.repository.heartbeat(task)))
            throw new WebRetirementError('LEASE_LOST');
          const response = await this.transport.request(origin, path);
          this.verify(task, path, response);
          probes.push({
            origin,
            path,
            status: response.status,
            revision: Number(response.headers['x-property-revision']),
            bodyDigest: webDigest(response.body),
          });
        }
      }
      if (!(await this.repository.authority(task)))
        throw new WebRetirementError('AUTHORITY');
      await this.repository.finish(task, acknowledgements, {
        protocolVersion: 1,
        scope: 'PROPERTY_PUBLICATION',
        payloadDigest: task.payloadDigest,
        probes,
      });
    } catch (error) {
      await this.repository.retry(
        task,
        error instanceof WebRetirementError ? error.code : 'DESTINATION',
      );
    }
  }
  private verify(
    task: PropertyDeletionWebTask & { site: PropertyWebSite },
    path: string,
    response: WebReply,
  ) {
    const h = response.headers;
    const detail = path.startsWith('/propiedades/');
    if (
      response.status !== (detail ? 410 : 200) ||
      h['x-property-protocol'] !== '1' ||
      h['x-property-site'] !== task.siteId ||
      h['x-property-deployment'] !== task.site.deploymentId ||
      !/^\d+$/.test(h['x-property-revision'] ?? '') ||
      Number(h['x-property-revision']) < task.revision ||
      !h['cache-control']?.includes('no-store') ||
      !h['cdn-cache-control']?.includes('no-store') ||
      !h['vercel-cdn-cache-control']?.includes('no-store') ||
      (h['age'] !== undefined && Number(h['age']) > 0) ||
      ['x-vercel-cache', 'x-nextjs-cache', 'cf-cache-status'].some((key) =>
        /^(HIT|STALE|UPDATING|REVALIDATED)$/i.test(h[key] ?? ''),
      )
    )
      throw new WebRetirementError('VERIFICATION');
    // Inspect embedded Flight/JSON links as well as ordinary HTML, including
    // terminal responses: a 410 carrying the old property is not withdrawal.
    const normalized = response.body
      .replace(/\\\//g, '/')
      .replace(/\\u002[fF]/g, '/')
      .replace(/\\"/g, '"');
    if (
      normalized.includes(task.propertyId) ||
      task.retiredSlugs.some((slug) =>
        new RegExp(`/propiedades/${slug}(?:[?"'<>\\s/]|$)`).test(normalized),
      )
    )
      throw new WebRetirementError('VERIFICATION');
    if (detail) {
      if (
        h['x-property-state'] !== 'GONE' ||
        !response.body.includes('Propiedad retirada')
      )
        throw new WebRetirementError('VERIFICATION');
      return;
    }
    if (path === '/sitemap.xml') {
      if (!response.body.includes('<urlset'))
        throw new WebRetirementError('VERIFICATION');
    } else if (path === '/') {
      if (
        !response.body.includes('data-property-publication="featured"') ||
        !response.body.includes('data-property-publication="recent"')
      )
        throw new WebRetirementError('VERIFICATION');
    } else if (!response.body.includes('data-property-publication="list"'))
      throw new WebRetirementError('VERIFICATION');
  }
}
