import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { googlePhoto } from './google-photo.js';

export async function serveGooglePhoto(req, res) {
  const protocol = req.socket.encrypted ? 'https' : 'http';
  const result = await googlePhoto(
    new Request(`${protocol}://${req.headers.host}/api/google-photo`, {
      method: req.method,
      headers: req.headers,
    })
  );
  res.writeHead(result.status, Object.fromEntries(result.headers));
  if (!result.body) return res.end();
  await pipeline(Readable.fromWeb(result.body), res).catch(() => res.destroy());
}
