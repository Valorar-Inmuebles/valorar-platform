/** Local Chrome/CDP only, no dependencies or remote browser/session access. */
import { spawn, ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const delay = (ms: number) =>
  new Promise<void>((r) => setTimeout(r, ms));
export async function until(check: () => Promise<boolean>, timeout = 60000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(250);
  }
  throw new Error('LOCAL_UAT_TIMEOUT');
}
export async function localNext(
  app: 'admin' | 'web',
  port: number,
  extra: Record<string, string>,
  build = false,
) {
  const cwd = resolve(__dirname, `../../${app}`);
  const cli = require.resolve('next/dist/bin/next', { paths: [cwd] });
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) =>
        /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|TEMP|TMP|USERPROFILE|APPDATA|LOCALAPPDATA|COMSPEC|PROCESSOR_ARCHITECTURE)$/i.test(
          key,
        ),
      ),
    ),
    ...extra,
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
  };
  if (build) {
    const child = spawn(process.execPath, [cli, 'build'], {
      cwd,
      env,
      stdio: 'pipe',
    });
    let output = '';
    const capture = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-8000);
    };
    child.stdout?.on('data', capture);
    child.stderr?.on('data', capture);
    await new Promise<void>((done, reject) => {
      child.once('error', reject);
      child.once('exit', (code) =>
        code === 0
          ? done()
          : reject(new Error(`LOCAL_NEXT_BUILD_FAILED:${app}\n${output}`)),
      );
    });
  }
  const child = spawn(
    process.execPath,
    [cli, 'start', '--hostname', '127.0.0.1', '--port', String(port)],
    { cwd, env, stdio: 'pipe' },
  );
  let ready = false;
  child.stdout?.on('data', (chunk: Buffer) => {
    if (chunk.toString().includes('Ready')) ready = true;
  });
  child.stderr?.on('data', () => {});
  try {
    await until(async () => {
      await Promise.resolve();
      if (child.exitCode !== null) throw new Error('LOCAL_NEXT_EXIT');
      return ready;
    });
    return child;
  } catch (error) {
    child.kill();
    throw error;
  }
}

export class LocalBrowser {
  private serial = 0;
  private readonly pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  private constructor(
    private readonly chrome: ChildProcess,
    private readonly socket: WebSocket,
  ) {
    socket.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as {
        id?: number;
        result?: unknown;
        error?: unknown;
      };
      if (!msg.id) return;
      const entry = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) entry?.reject(new Error('LOCAL_CDP_ERROR'));
      else entry?.resolve(msg.result);
    });
  }
  static async open() {
    const profile = mkdtempSync(
      join(resolve(__dirname, '../../../../'), 'valorar-r2-browser-'),
    );
    const chrome = spawn(
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      [
        '--headless=new',
        '--remote-debugging-port=0',
        '--remote-debugging-address=127.0.0.1',
        `--user-data-dir=${profile}`,
        '--no-first-run',
        '--no-default-browser-check',
        'about:blank',
      ],
      { stdio: 'ignore' },
    );
    let port = '';
    try {
      await until(async () => {
        await Promise.resolve();
        try {
          port = readFileSync(
            join(profile, 'DevToolsActivePort'),
            'utf8',
          ).split('\n')[0];
          return /^\d+$/.test(port);
        } catch {
          return false;
        }
      });
      const tabs = (await (
        await fetch(`http://127.0.0.1:${port}/json/list`)
      ).json()) as { type: string; webSocketDebuggerUrl: string }[];
      const url = tabs.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
      if (!url || !url.startsWith(`ws://127.0.0.1:${port}/`))
        throw new Error('LOCAL_CDP_TARGET');
      const socket = new WebSocket(url);
      await new Promise<void>((done, reject) => {
        socket.addEventListener('open', () => done(), { once: true });
        socket.addEventListener(
          'error',
          () => reject(new Error('LOCAL_CDP_CONNECT')),
          { once: true },
        );
      });
      return new LocalBrowser(chrome, socket);
    } catch (error) {
      chrome.kill();
      throw error;
    }
  }
  async call(
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<unknown> {
    const id = ++this.serial;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('LOCAL_CDP_TIMEOUT'));
      }, 30000);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression: string) {
    const reply = (await this.call('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })) as { result: { value?: unknown }; exceptionDetails?: unknown };
    if (reply.exceptionDetails) throw new Error('LOCAL_BROWSER_SCRIPT');
    return reply.result.value;
  }
  close() {
    this.socket.close();
    this.chrome.kill();
  }
}
