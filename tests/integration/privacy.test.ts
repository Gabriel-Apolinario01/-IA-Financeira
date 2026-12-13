import assert from 'node:assert/strict';
import test from 'node:test';
import { authFixture } from './auth-fixture';
import { POST as auth } from '../../app/api/auth/[...all]/route';
import { GET as info, POST as download, DELETE as erase } from '../../app/api/account/route';
import { GET as state } from '../../app/api/state/route';
import { POST as command } from '../../app/api/command/route';
import { POST as chat } from '../../app/api/chat/route';
import { FinanceRepository } from '../../lib/repository';

test('privacidade com PostgreSQL e titulares sintéticos', { timeout: 120_000 }, async t => {
  const { pool, request, cookieOf } = await authFixture(t);
  const password = 'Synthetic-privacy-42!';
  const signup = async (name: string) => {
    const response = await auth(request('/api/auth/sign-up/email', { name, email: name + '@example.test', password }));
    assert.equal(response.status, 200);
    return cookieOf(response);
  };
  const own = await signup('titular');
  const peer = await signup('outro');
  const metadata = async (cookie: string) => (await info(request('/api/account', undefined, cookie))).json();
  const read = async (cookie = own) => (await state(request('/api/state', undefined, cookie))).json();
  const save = async (type: string, payload: Record<string, unknown>, snapshot?: {revision: number; generation: string}) => {
    const { generation, revision } = snapshot ?? await read();
    return command(request('/api/command', { generation, revision, command: { id: crypto.randomUUID(), type, payload } }, own));
  };
  const post = (body: object, cookie = own) => download(request('/api/account', { action: 'export', password, ...body }, cookie));
  const remove = (body: object, cookie = own) => erase(new Request(request('/api/account', { password, ...body }, cookie), { method: 'DELETE' }));
  const registration = await metadata(own);
  const owner = (await pool.query('SELECT id FROM "user" WHERE email=$1', [registration.email])).rows[0].id;
  const transaction = { id: 'movimento', description: '=Teste "local"', type:'income', date:'2026-12-01', amount: 4455,
    category:'outros', status:'realized', expenseKind:'variable' };
  assert.equal((await save('transaction.save', transaction)).status, 200);

  await t.test('exportação JSON e CSV exigem prova, minimizam o conteúdo e isolam o cadastro', async () => {
    assert.equal((await post({}, '')).status, 401);
    assert.equal((await download(request('/api/account', {action:'export',password}, own, 'https://example.invalid'))).status, 403);
    assert.notEqual((await post({ password:'inválida' })).status, 200);
    assert.equal((await post({ userId: owner }, peer)).status, 400);
    const response = await post({});
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control')!, /no-store/);
    const data = await response.json();
    assert.equal(data.schemaVersion, 2);
    assert.equal(data.registration.email, registration.email);
    assert.equal(data.state.transactions[0].amount, 4455);
    assert.equal(data.consents.chatMessages.enabled, false);
    assert.doesNotMatch(JSON.stringify(data), /"password"|"token"|"secret"|"backupCodes"|outro@example/);
    const other = await (await post({}, peer)).json();
    assert.equal(other.state.transactions.length, 0);
    const csv = await (await post({format:'csv'})).text();
    assert.ok(csv.includes(`"'=Teste ""local"""`));
  });

  await t.test('revogar o chat impede outro envio e mantém a resposta local com totais', async sub => {
    process.env.AI_ENABLED = 'true'; process.env.AI_PROVIDER = 'groq';
    process.env.GROQ_MODEL = 'fixture'; process.env.GROQ_API_KEY = 'synthetic';
    let calls = 0;
    sub.mock.method(globalThis, 'fetch', async () => { calls++; return new Response(null, {status:503}); });
    const ask = () => {
      const req = request('/api/chat', { month:'2026-12', question:'Como organizar minha renda?', history:[], shareMessages:true, shareMetrics:true }, own);
      req.headers.set('x-las-generation', registration.generation);
      return chat(req);
    };
    await ask(); assert.equal(calls, 0);
    assert.equal((await save('profile.update', {chatMessages:true,chatMetrics:true})).status, 200);
    await ask(); assert.equal(calls, 1);
    // Change the privacy gate after initial authentication, before the financial snapshot.
    const original = FinanceRepository.prototype.consumeRate;
    let closing: string | null = null;
    const rate = sub.mock.method(FinanceRepository.prototype, 'consumeRate', async function(this: FinanceRepository,
      ...args: Parameters<typeof original>) {
      await original.apply(this, args);
      if (args[1] === 'chat') await pool.query('UPDATE workspaces SET bank_required=true, bank_closing=$2 WHERE email_user_id=$1', [owner, closing]);
    });
    try {
      assert.equal((await (await ask()).json()).mode, 'local');
      closing = 'clear';
      assert.equal((await ask()).status, 409);
      assert.equal(calls, 1);
    } finally {
      rate.mock.restore();
      await pool.query('UPDATE workspaces SET bank_required=false, bank_closing=NULL WHERE email_user_id=$1', [owner]);
    }
    assert.equal((await save('profile.update', {chatMessages:false})).status, 200);
    const local = await (await ask()).json();
    assert.equal(local.mode, 'local'); assert.match(local.facts.join(' '), /44,55/); assert.equal(calls, 1);
    const { consents } = await (await post({})).json();
    assert.equal(consents.chatMessages.version, 1); assert.ok(Date.parse(consents.chatMessages.changedAt));
  });

  await t.test('limpeza troca a geração, elimina recibos e mantém o acesso', async () => {
    const old = await read();
    const clear = {action:'clear', confirmation:'EXCLUIR DADOS', generation:old.generation};
    assert.equal((await remove({...clear,confirmation:'EXCLUIR'})).status, 400);
    const [cleared, concurrent] = await Promise.all([remove(clear), save('profile.update',{name:'Temporário'},old)]);
    assert.ok([409,200].includes(concurrent.status)); assert.equal(cleared.status,200);
    const fresh = await read();
    assert.notEqual(fresh.generation, old.generation); assert.equal(fresh.state.profile.name, '');
    assert.deepEqual(fresh.state.transactions, []); assert.equal(fresh.revision, 0);
    assert.equal((await save('transaction.save',transaction,old)).status,409);
    assert.equal((await remove(clear)).status,409);
    const stored = await pool.query('SELECT processed_json FROM workspaces WHERE owner_id=$1',['email:'+owner]);
    assert.deepEqual(JSON.parse(stored.rows[0].processed_json), {});
    assert.equal((await save('transaction.save',transaction)).status,200);
  });

  await t.test('falha transacional preserva a conta; exclusão revoga sessões e bloqueia escritas antigas', async () => {
    const second = cookieOf(await auth(request('/api/auth/sign-in/email', {email:registration.email,password})));
    const body = {action:'delete-account',confirmation:'EXCLUIR CONTA',generation:(await read()).generation};
    await pool.query("INSERT INTO verification (id,identifier,value,\"expiresAt\",\"createdAt\",\"updatedAt\") VALUES ('proof','temporary',$1,now()+interval '1 minute',now(),now())",[owner]);
    await pool.query(`CREATE FUNCTION privacy_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'synthetic'; END $$;
      CREATE TRIGGER privacy_test_failure BEFORE DELETE ON "user" FOR EACH ROW EXECUTE FUNCTION privacy_test_failure()`);
    try {
      assert.equal((await remove(body)).status,503);
      assert.equal((await read()).state.transactions.length,1);
      assert.equal((await pool.query("SELECT id FROM verification WHERE id='proof'")).rowCount,1);
    } finally { await pool.query('DROP TRIGGER privacy_test_failure ON "user"'); }
    const old = await read();
    const [deleted] = await Promise.all([remove(body),save('profile.update',{name:'Concorrente'},old)]);
    assert.equal(deleted.status,200);
    for (const cookie of [own,second]) assert.equal((await state(request('/api/state',undefined,cookie))).status,401);
    for (const table of ['account','session','twoFactor']) assert.equal((await pool.query('SELECT id FROM "'+table+'" WHERE "userId"=$1',[owner])).rowCount,0);
    assert.equal((await pool.query('SELECT id FROM verification WHERE value=$1',[owner])).rowCount,0);
    assert.equal((await pool.query('SELECT owner_id FROM workspaces WHERE email_user_id=$1',[owner])).rowCount,0);
    assert.equal((await pool.query('SELECT owner_id FROM rate_limits WHERE email_user_id=$1',[owner])).rowCount,0);
    await assert.rejects(pool.query("INSERT INTO workspaces (owner_id,generation,state_json,created_at,updated_at) VALUES ($1,'stale','{}','','')",['email:'+owner]), {code:'23503'});
    assert.equal((await metadata(peer)).email, 'outro@example.test');
  });

  await t.test('Easy Auth limita ações à prova recente da plataforma e preserva a identidade externa', async () => {
    process.env.AZURE_AUTH_MODE = 'app-service'; process.env.WEBSITE_SITE_NAME = 'synthetic';
    process.env.WEBSITE_AUTH_ENABLED = 'true'; process.env.AZURE_TENANT_ID = 'tenant';
    const external = (action: string, seconds: number) => {
      const req = request('/api/account', {action,confirmation:'EXCLUIR CONTA'});
      req.headers.set('x-ms-client-principal', Buffer.from(JSON.stringify({auth_typ:'aad',claims:[
        {typ:'tid',val:'tenant'},{typ:'oid',val:'subject'},{typ:'email',val:'external@example.test'},
        {typ:'auth_time',val:String(seconds)},{typ:'amr',val:'mfa'},
      ]})).toString('base64'));
      return req;
    };
    const now = Math.floor(Date.now()/1000);
    assert.equal((await download(external('export', now-600))).status,403);
    const exported = await download(external('export', now));
    assert.equal(exported.status,200);
    assert.equal((await exported.json()).registration.id,'tenant:subject');
    const headers = external('export', now).headers;
    const workspace = await (await state(new Request(process.env.BETTER_AUTH_URL+'/api/state',{headers}))).json();
    headers.set('x-las-generation', workspace.generation);
    const question = { month:'2026-12', question:'Como organizar minha renda?', history:[], shareMessages:false, shareMetrics:false };
    const ask = () => chat(new Request(process.env.BETTER_AUTH_URL+'/api/chat',{method:'POST', headers, body:JSON.stringify(question)}));
    assert.equal((await ask()).status,200);
    headers.set('x-las-generation', registration.generation);
    assert.equal((await ask()).status,409);
    assert.equal((await erase(new Request(external('delete-account',now),{method:'DELETE'}))).status,403);
  });
});
