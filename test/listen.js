import { randomInt } from 'node:crypto';
import { once } from 'node:events';

// Some Windows hosts allocate ports between 1024 and 15000 for listen(0).
// That range includes ports blocked by Fetch. Retry bind collisions only.
/** @param {import('node:http').Server} server */
export async function listenForTest(server) {
  for (let attempt = 1; ; attempt++) {
    const port = randomInt(20000, 49000);
    try {
      server.listen(port, '127.0.0.1');
      await once(server, 'listening');
      return 'http://127.0.0.1:' + port;
    } catch (err) {
      if (err.code !== 'EADDRINUSE' || attempt >= 10) throw err;
    }
  }
}
