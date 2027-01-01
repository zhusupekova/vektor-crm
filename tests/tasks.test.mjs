import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import 'tsx/esm';

const url = process.env.TEST_DATABASE_URL;
test('task API and PostgreSQL audit trail', { skip: !url }, async t => {
  const schema = 'test_' + randomUUID().replaceAll('-', '');
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query('CREATE SCHEMA ' + schema);
  t.after(async () => {
    await global._postgresPool?.end();
    await client.query('DROP SCHEMA ' + schema + ' CASCADE');
    await client.end();
  });
  await client.query('SET search_path TO ' + schema);
  const ddl = readFileSync(new URL('../docs/init.sql', import.meta.url), 'utf8');
  await client.query(ddl.replaceAll('"public".', ''));
  const config = client.connectionParameters;
  Object.assign(process.env, {
    SQL_HOST: config.host, SQL_USER: config.user, SQL_PASSWORD: config.password || '',
    SQL_DB_NAME: config.database, PGPORT: String(config.port),
    PGOPTIONS: '-c search_path=' + schema, FIREBASE_OWNER_UID: 'owner',
  });
  const { app } = await import('../server.ts');
  const { adminAuth } = await import('../src/lib/firebase-admin.ts');
  t.mock.method(adminAuth, 'verifyIdToken', async uid => {
    if (uid === 'expired') throw Error('expired');
    return { uid, email: uid + '@example.org' };
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise(resolve => server.once('listening', resolve));
  const call = (uid, path, method = 'GET', body) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method, headers: { 'Content-Type': 'application/json', ...(uid && { Authorization: 'Bearer ' + uid }) },
      body: JSON.stringify(body),
    });

  await t.test('reject missing and expired identities', async () => {
    for (const uid of ['', 'expired']) assert.equal((await call(uid, 'tasks')).status, 401);
  });
  for (const uid of ['owner', 'author', 'worker', 'other']) assert.equal((await call(uid, 'me')).status, 200);
  const worker = (await client.query("SELECT id FROM users WHERE uid='worker'")).rows[0];
  const project = (await client.query('SELECT id FROM projects LIMIT 1')).rows[0];
  const body = { projectId: project.id, assigneeId: worker.id, title: 'Review release',
    status: 'backlog', priority: 'medium', estimateHours: 2, dueDate: '2030-01-10' };
  const response = await call('author', 'tasks', 'POST', body);
  assert.equal(response.status, 201);
  const { item } = await response.json();
  const path = 'tasks/' + item.id;
  await t.test('invalid task payloads are rejected without writes', async () => {
    const taskCount = (await client.query('SELECT count(*)::int AS n FROM tasks')).rows[0].n;
    const logCount = (await client.query('SELECT count(*)::int AS n FROM activity_logs')).rows[0].n;
    const before = (await client.query('SELECT title, status FROM tasks WHERE id=$1', [item.id])).rows[0];
    assert.equal((await call('author', 'tasks', 'POST', { ...body, title: '  ' })).status, 400);
    assert.equal((await call('author', 'tasks', 'POST', { ...body, status: 'unknown' })).status, 400);
    assert.equal((await call('author', 'tasks', 'POST', { ...body, estimateHours: 0 })).status, 400);
    assert.equal((await call('author', 'tasks', 'POST', { ...body, dueDate: 'not-a-date' })).status, 400);
    assert.equal((await call('owner', path, 'PATCH', { ...body, title: '  ', status: 'done' })).status, 400);
    assert.deepEqual((await client.query('SELECT title, status FROM tasks WHERE id=$1', [item.id])).rows[0], before);
    assert.equal((await client.query('SELECT count(*)::int AS n FROM tasks')).rows[0].n, taskCount);
    assert.equal((await client.query('SELECT count(*)::int AS n FROM activity_logs')).rows[0].n, logCount);
  });
  
  await t.test('unrelated member cannot edit or read privileged logs', async () => {
    assert.equal((await call('other', path, 'PATCH', body)).status, 403);
    assert.equal((await call('other', 'audit-logs')).status, 403);
    assert.equal((await call('owner', 'audit-logs')).status, 200);
  });
  await t.test('assignee can edit but cannot delete', async () => {
    assert.equal((await call('worker', path, 'PATCH', { ...body, status: 'review' })).status, 200);
    assert.equal((await call('worker', path, 'DELETE')).status, 403);
  });
  await t.test('failed audit insert rolls back task update', async () => {
    await client.query("ALTER TABLE activity_logs ADD CHECK (action <> 'update') NOT VALID");
    assert.equal((await call('owner', path, 'PATCH', body)).status, 500);
    assert.equal((await client.query('SELECT status FROM tasks WHERE id=$1', [item.id])).rows[0].status, 'review');
  });
  await t.test('concurrent deletes yield one audit entry', async () => {
    const results = await Promise.all(['author', 'owner'].map(uid => call(uid, path, 'DELETE')));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 404]);
    const logs = await client.query("SELECT action FROM activity_logs WHERE entity_type='task' AND entity_id=$1 ORDER BY id", [item.id]);
    assert.deepEqual(logs.rows.map(r => r.action), ['create', 'update', 'delete']);
  });
});
