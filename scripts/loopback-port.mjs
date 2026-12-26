import net from 'node:net';

export async function getFreePort({
  message = 'Could not allocate a loopback port.',
  unref = false,
} = {}) {
  const server = net.createServer();
  if (unref) server.unref();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  await new Promise((resolve, reject) =>
    server.close(error => (error ? reject(error) : resolve()))
  );
  if (!address || typeof address === 'string') throw new Error(message);
  return address.port;
}
