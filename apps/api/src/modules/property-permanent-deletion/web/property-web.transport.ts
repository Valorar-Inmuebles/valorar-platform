import { Injectable } from '@nestjs/common';
import { safeOrigin, WebRetirementError } from './property-web.protocol';

export interface WebReply {
  status: number;
  headers: Record<string, string>;
  body: string;
}
@Injectable()
export class PropertyWebTransport {
  async request(
    origin: string,
    path: string,
    body?: unknown,
    secret?: string,
  ): Promise<WebReply> {
    const response = await fetch(`${safeOrigin(origin)}${path}`, {
      method: body ? 'POST' : 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
      headers: body
        ? {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${secret}`,
          }
        : { Accept: path === '/sitemap.xml' ? 'application/xml' : 'text/html' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    // Bound memory and do not retain public response bodies in durable evidence.
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    if (reader)
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > 8 * 1024 * 1024) {
          await reader.cancel();
          throw new WebRetirementError('VERIFICATION');
        }
        chunks.push(value);
      }
    return {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body: Buffer.concat(chunks).toString('utf8'),
    };
  }
}
