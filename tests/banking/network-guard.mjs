// Loaded only in the synthetic HTTP test child. Fail the test even if a dependency swallows the error.
import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import { Socket } from 'node:net';
import { appendFileSync } from 'node:fs';
const connect = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const values = Array.isArray(args[0]) ? args[0] : args;
  const options = values[0];
  const host = typeof options === 'object' ? options.host : typeof values[1] === 'string' ? values[1] : undefined;
  if (host && !['127.0.0.1', '::1', 'localhost'].includes(host)) {
    appendFileSync(finpilotEnv('TEST_NETWORK_LOG'), 'external connection attempted\n');
    throw new Error('Non-loopback connection in synthetic test');
  }
  return connect.apply(this, args);
};
