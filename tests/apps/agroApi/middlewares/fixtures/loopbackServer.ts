import type { Server } from 'node:http';
import type { Express } from 'express';

// `request(app)` opens a server per request on the wildcard address, and a socket
// another test process binds to 127.0.0.1 on that same port can take the request
// and answer 404. One server bound to 127.0.0.1 avoids it.
export const listenOnLoopback = (app: Express): Promise<Server> =>
  new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', (error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(server);
    });
  });

export const closeServer = (server: Server): Promise<void> =>
  new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
