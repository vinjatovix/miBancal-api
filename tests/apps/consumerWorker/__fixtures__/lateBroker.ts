import { connect, createServer, type Server, type Socket } from 'node:net';

const HOST = '127.0.0.1';

const listen = (server: Server, port: number): Promise<void> =>
  new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, resolve);
  });

const closeServer = (server: Server): Promise<void> =>
  new Promise((resolve) => {
    server.close(() => resolve());
  });

const freePort = async (): Promise<number> => {
  const server = createServer();
  await listen(server, 0);
  const address = server.address();
  await closeServer(server);
  if (address === null || typeof address === 'string')
    throw new TypeError('The server has no port');

  return address.port;
};

export type LateBroker = {
  address: string;
  open: () => Promise<void>;
  close: () => Promise<void>;
};

/** An address that refuses connections until it opens and leads to a real broker. */
export const buildLateBroker = async (broker: string): Promise<LateBroker> => {
  const [host = 'localhost', brokerPort] = broker.split(':');
  const port = await freePort();
  const sockets = new Set<Socket>();
  const track = (socket: Socket, peer: Socket): void => {
    sockets.add(socket);
    socket.on('error', () => peer.destroy());
    socket.on('close', () => {
      sockets.delete(socket);
      peer.destroy();
    });
  };
  const server = createServer((incoming) => {
    const outgoing = connect(Number(brokerPort), host);
    track(incoming, outgoing);
    track(outgoing, incoming);
    incoming.pipe(outgoing).pipe(incoming);
  });

  return {
    address: `${HOST}:${port}`,
    open: () => listen(server, port),
    close: async () => {
      for (const socket of sockets) socket.destroy();
      if (server.listening) await closeServer(server);
    }
  };
};
