import { fixtureEnv } from './fixture-env.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCookies } from 'better-auth/cookies';
import { createEmailAuth } from '../lib/auth-config.mjs';
import { getAzureUser } from '../app/azure-auth';

test('cookies de sessão usam atributos da origem configurada pelo servidor', (t) => {
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...fixtureEnv(env), BETTER_AUTH_SECRET: 'synthetic-cookie-policy-test-secret-only' };
  for (const [origin, secure] of [['http://localhost:5174', false], ['https://finpilot.example.test', true]] as const) {
    process.env.BETTER_AUTH_URL = origin;
    const { sessionToken } = getCookies(createEmailAuth(undefined).options);
    assert.equal(sessionToken.name.startsWith('__Secure-'), secure);
    assert.equal(sessionToken.attributes.secure, secure);
    assert.equal(sessionToken.attributes.httpOnly, true);
    assert.equal(sessionToken.attributes.sameSite, 'lax');
    assert.equal(sessionToken.attributes.path, '/');
  }
  process.env.BETTER_AUTH_URL = 'http://finpilot.example.test';
  assert.throws(() => createEmailAuth(undefined));
  delete process.env.BETTER_AUTH_SECRET;
  assert.throws(() => createEmailAuth(undefined));
});

test('Easy Auth exige modo explícito, plataforma habilitada e tenant configurado', (t) => {
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...fixtureEnv(env), AZURE_AUTH_MODE: 'email', AZURE_TENANT_ID: 'tenant-test',
    WEBSITE_SITE_NAME: 'test-site', WEBSITE_AUTH_ENABLED: 'true' };
  const headers = new Headers();
  const principal = (value: unknown) => headers.set('x-ms-client-principal', Buffer.from(JSON.stringify(value)).toString('base64'));
  principal({ auth_typ: 'aad', claims: [{ typ: 'tid', val: 'tenant-test' }, { typ: 'oid', val: 'user-test' }] });
  assert.equal(getAzureUser(headers), null);
  process.env.AZURE_AUTH_MODE = 'app-service';
  assert.equal(getAzureUser(headers)?.userId, 'tenant-test:user-test');
  process.env.WEBSITE_AUTH_ENABLED = 'false';
  assert.equal(getAzureUser(headers), null);
  process.env.WEBSITE_AUTH_ENABLED = 'true';
  process.env.AZURE_TENANT_ID = 'other-test';
  assert.equal(getAzureUser(headers), null);
  principal(null);
  assert.equal(getAzureUser(headers), null);
});
