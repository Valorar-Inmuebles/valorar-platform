jest.mock('./property-web.repository', () => ({
  PropertyWebRepository: class {},
}));
import { PropertyWebWorker } from './property-web.worker';
import { publicProbePaths, webDigest } from './property-web.protocol';
import type { WebReply } from './property-web.transport';

describe('durable Web worker — simulated destinations only', () => {
  const payload = {
    protocolVersion: 1,
    taskId: 'task',
    tenantId: 'tenant',
    siteId: 'site',
    operationId: 'op',
    propertyId: 'retired-id',
    revision: 4,
    retiredSlugs: ['retired', 'old-alias'],
    deploymentId: 'release',
  };
  const task = {
    ...payload,
    id: 'task',
    payload,
    payloadDigest: webDigest(payload),
    attempts: 1,
    leaseToken: 'token',
    site: {
      id: 'site',
      origins: ['https://site.example', 'https://alias.example'],
      credentialRef: 'PROPERTY_WEB_TEST_SECRET',
      deploymentId: 'release',
    },
  };
  const repository = {
    authority: jest.fn(),
    heartbeat: jest.fn(),
    retry: jest.fn(),
    finish: jest.fn(),
    claim: jest.fn(),
  };
  const transport = { request: jest.fn() };
  const worker = new PropertyWebWorker(repository as never, transport);
  const reply = (path: string, body?: unknown): WebReply =>
    body
      ? {
          status: 200,
          headers: {},
          body: JSON.stringify({
            ...payload,
            payloadDigest: task.payloadDigest,
            outcome: 'INVALIDATED',
          }),
        }
      : {
          status: path.startsWith('/propiedades/') ? 410 : 200,
          headers: {
            'x-property-protocol': '1',
            'x-property-site': 'site',
            'x-property-deployment': 'release',
            'x-property-revision': '4',
            'cache-control': 'private, no-store',
            'cdn-cache-control': 'no-store',
            'vercel-cdn-cache-control': 'no-store',
            'x-property-state': 'GONE',
          },
          body: path.startsWith('/propiedades/')
            ? 'Propiedad retirada'
            : path === '/sitemap.xml'
              ? '<urlset></urlset>'
              : '<span data-property-publication="list"></span><span data-property-publication="featured"></span><span data-property-publication="recent"></span>',
        };
  beforeEach(() => {
    jest.resetAllMocks();
    process.env.PROPERTY_WEB_TEST_SECRET = 's'.repeat(40);
    repository.authority.mockResolvedValue(true);
    repository.heartbeat.mockResolvedValue(true);
    repository.finish.mockResolvedValue(true);
    transport.request.mockImplementation(
      (_origin: string, path: string, body?: unknown) =>
        Promise.resolve(reply(path, body)),
    );
  });
  afterAll(() => {
    delete process.env.PROPERTY_WEB_TEST_SECRET;
  });
  it('requires ACK plus canonical probes of every origin, alias and listingType', async () => {
    await worker.process(task as never);
    expect(repository.finish).toHaveBeenCalledTimes(1);
    expect(repository.retry).not.toHaveBeenCalled();
    expect(transport.request).toHaveBeenCalledTimes(
      2 * (1 + publicProbePaths.length + 8),
    );
    expect(repository.authority).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(repository.finish.mock.calls)).not.toContain(
      'ssssssss',
    );
  });
  it.each([
    'down',
    'stale',
    'cdn-cacheable',
    'old-revision',
    'missing-marker',
    'leaked-link',
    'leaked-flight',
    'leaked-gone-body',
    'wrong-site',
    'wrong-ack',
    'redirect',
  ])('keeps %s pending instead of certifying absence', async (failure) => {
    transport.request.mockImplementation(
      (_origin: string, path: string, body?: unknown) => {
        const r = reply(path, body);
        if (failure === 'down')
          throw new Error(
            'https://secret:password@provider.invalid?token=private',
          );
        if (failure === 'wrong-ack' && body) r.body = '{}';
        if (!body) {
          if (failure === 'stale') r.headers['x-vercel-cache'] = 'HIT';
          if (failure === 'cdn-cacheable')
            r.headers['vercel-cdn-cache-control'] = 'max-age=3600';
          if (failure === 'old-revision')
            r.headers['x-property-revision'] = '3';
          if (failure === 'wrong-site') r.headers['x-property-site'] = 'other';
          if (failure === 'missing-marker') r.body = 'generic error page';
          if (failure === 'leaked-link')
            r.body +=
              '<a href="/propiedades/retired?listingType=SALE">stale</a>';
          if (failure === 'leaked-flight')
            r.body += String.raw`<script>self.__next_f.push([1,"{\"href\":\"\/propiedades\/old-alias\"}"])</script>`;
          if (
            failure === 'leaked-gone-body' &&
            path.startsWith('/propiedades/')
          )
            r.body += 'retired-id';
          if (failure === 'redirect') r.status = 307;
        }
        return Promise.resolve(r);
      },
    );
    await worker.process(task as never);
    expect(repository.finish).not.toHaveBeenCalled();
    expect(repository.retry).toHaveBeenCalledWith(
      task,
      expect.stringMatching(/^(DESTINATION|VERIFICATION|ACK_INVALID)$/),
    );
  });
  it('ignores similarly named legitimate slugs and retries idempotently after lost ACK', async () => {
    transport.request.mockImplementation(
      (_o: string, path: string, body?: unknown) => {
        const r = reply(path, body);
        if (!body && !path.startsWith('/propiedades/'))
          r.body += '<a href="/propiedades/retired-2">live</a>';
        return Promise.resolve(r);
      },
    );
    await worker.process(task as never);
    await worker.process(task as never);
    expect(repository.finish).toHaveBeenCalledTimes(2);
    expect(repository.retry).not.toHaveBeenCalled();
  });
  it('fences stale lease holders and uncommitted operations before network work', async () => {
    repository.heartbeat.mockResolvedValue(false);
    await worker.process(task as never);
    expect(transport.request).not.toHaveBeenCalled();
    expect(repository.retry).toHaveBeenLastCalledWith(task, 'LEASE_LOST');
    repository.authority.mockResolvedValue(false);
    await worker.process(task as never);
    expect(repository.retry).toHaveBeenLastCalledWith(task, 'AUTHORITY');
  });
  it('claims only the requested tenant/operation and verifies multiple sites independently', async () => {
    const second = {
      ...task,
      id: 'second-task',
      siteId: 'second-site',
      site: {
        ...task.site,
        id: 'second-site',
        origins: ['https://second.example'],
      },
      payload: { ...payload, taskId: 'second-task', siteId: 'second-site' },
    };
    second.payloadDigest = webDigest(second.payload);
    repository.claim
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(second)
      .mockResolvedValue(null);
    transport.request.mockImplementation(
      (_origin: string, path: string, body?: unknown) => {
        const r = reply(path, body);
        if (_origin === 'https://second.example') {
          if (body)
            r.body = JSON.stringify({
              ...second.payload,
              payloadDigest: second.payloadDigest,
              outcome: 'INVALIDATED',
            });
          else r.headers['x-property-site'] = 'second-site';
        }
        return Promise.resolve(r);
      },
    );
    await worker.tick('tenant', 'op');
    expect(repository.claim).toHaveBeenCalledWith('tenant', 'op');
    expect(repository.finish).toHaveBeenCalledTimes(2);
    expect(repository.retry).not.toHaveBeenCalled();
  });
  it('retries a lost ACK and records evidence only after a later verified replay', async () => {
    transport.request.mockRejectedValueOnce(new Error('timeout'));
    await worker.process(task as never);
    expect(repository.retry).toHaveBeenCalledWith(task, 'DESTINATION');
    expect(repository.finish).not.toHaveBeenCalled();
    await worker.process(task as never);
    expect(repository.finish).toHaveBeenCalledTimes(1);
  });
});
