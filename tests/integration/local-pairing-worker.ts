import { POST } from '../../app/api/banking/pair/route';
import { closeAzurePostgresPool } from '../../lib/azure-postgres';

// Exercise the same inherited process channel that connects Next to the supervisor.
process.on('message', async (message: {
  type: string; id: string; body: object; cookie: string; origin: string; host: string;
}) => {
  if (message.type !== 'post') return;
  const { id, body, origin, cookie, host } = message;
  const response = await POST(new Request(process.env.BETTER_AUTH_URL + '/api/banking/pair', {
    method: 'POST', headers: { host, origin, cookie, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }));
  process.send!({ type: 'response', id, status: response.status,
    cache: response.headers.get('cache-control'), data: await response.json() });
});
process.once('disconnect', () => void closeAzurePostgresPool());
