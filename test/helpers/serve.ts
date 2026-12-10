import http, { type Server } from 'node:http';
import { once } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import type { AddressInfo } from 'node:net';
import { mock } from 'node:test';

export interface Preview {
  server: Server;
  /** The port serve.ts asked for; the server really listens on a free one. */
  requestedPort: number;
  /** Lines serve.ts logged on startup. */
  logged: string[];
  get: (path: string) => Promise<Response>;
  close: () => void;
}

/** Import serve.ts, which starts the server, on a free port. Works once per process. */
export async function startPreview(): Promise<Preview> {
  let server: Server | undefined;
  let requestedPort = NaN;
  const logged: string[] = [];
  const log = mock.method(console, 'log', (line: string) => logged.push(line));

  const createServer = http.createServer as (listener: http.RequestListener) => Server;
  http.createServer = ((listener: http.RequestListener) => {
    server = createServer(listener);
    const listen = server.listen.bind(server);
    server.listen = ((port: number, callback: () => void) => {
      requestedPort = port;
      return listen(0, '127.0.0.1', callback);
    }) as Server['listen'];
    return server;
  }) as typeof http.createServer;
  syncBuiltinESMExports();

  await import('../../src/build/serve.ts');
  if (!server) {
    throw new Error('serve.ts did not create a server');
  }
  const started = server;
  if (!started.listening) {
    await once(started, 'listening');
  }
  log.mock.restore();
  const { port } = started.address() as AddressInfo;
  return {
    server: started,
    requestedPort,
    logged,
    get: (path) => fetch(`http://127.0.0.1:${port}${path}`),
    close: () => {
      started.close();
      started.closeAllConnections();
    },
  };
}
