import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle } from '../server/services/router.mjs';
// Nama donatur sengaja berbeda per akun; angka agregat harus sama.
const numeric = d => ({ ...d, topDonors: [] });

test('Login, separate permissions, aggregate updates, logout', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ss-test-'));
    process.env.SS_DATA_DIR = dir;
    await copyFile('private/seed.json', join(dir, 'seed.json'));
    const call = (path, method = 'GET', body, token = '') => handle(new Request('http://localhost/api/' + path, { method, headers: { 'Content-Type': 'application/json', cookie: token }, body: body === undefined ? undefined : JSON.stringify(body) }));
    try {
        assert.equal((await call('dashboard')).status, 401);
        assert.equal((await call('login', 'POST', { username: 'riani', password: 'wrong' })).status, 401);
        const r = await call('login', 'POST', { username: 'riani', password: '123456' });
        const g = await call('login', 'POST', { username: 'galis', password: '123456' });
        assert.equal(r.status, 200);
        assert.equal(g.status, 200);
        const rt = r.headers.get('set-cookie').split(';')[0], gt = g.headers.get('set-cookie').split(';')[0];
        const rw = await (await call('workspace', 'GET', undefined, rt)).json();
        const gw = await (await call('workspace', 'GET', undefined, gt)).json();
        assert.ok(rw.profiles.length && gw.profiles.length);
        assert.ok(rw.transactions.every(t => t.category === 'personal'));
        assert.ok(gw.transactions.every(t => ['csr', 'holding'].includes(t.category)));
        const before = await (await call('dashboard', 'GET', undefined, rt)).json();
        assert.deepEqual(numeric(before), numeric(await (await call('dashboard', 'GET', undefined, gt)).json()));
        assert.equal((await call('profiles/' + encodeURIComponent(gw.profiles[0].id), 'PATCH', { note: 'forbidden' }, rt)).status, 403);
        assert.equal((await call('profiles/' + encodeURIComponent(rw.profiles[0].id), 'PATCH', { note: 'forbidden' }, gt)).status, 403);
        const payload = { name: 'Test Mitra', category: 'csr', date: '2026-12-17', fund: 'NON AKAD', amount: 123456, receipt: 'TEST-123456' };
        assert.equal((await call('transactions', 'POST', payload, rt)).status, 403);
        assert.equal((await call('profiles', 'POST', { name: 'Forbidden', category: 'csr' }, rt)).status, 403);
        assert.equal((await call('profiles', 'POST', { name: 'Prospek Riani', category: 'personal' }, rt)).status, 201);
        assert.equal((await call('transactions', 'POST', { ...payload, profileId: rw.profiles[0].id }, gt)).status, 403);
        assert.equal((await call('transactions', 'POST', payload, gt)).status, 201);
        const after = await (await call('dashboard', 'GET', undefined, rt)).json();
        assert.equal(after.totalMinor - before.totalMinor, 12345600);
        assert.deepEqual(numeric(after), numeric(await (await call('dashboard', 'GET', undefined, gt)).json()));
        assert.equal((await call('transactions', 'POST', payload, gt)).status, 409);
        const logout = await call('logout', 'POST', undefined, rt);
        assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
        assert.equal((await call('me')).status, 401);
    }
    finally {
        await rm(dir, { recursive: true, force: true });
        delete process.env.SS_DATA_DIR;
    }
});