import test from 'node:test';
import assert from 'node:assert/strict';

import {
    mkdtemp,
    copyFile,
    readFile,
    rm
} from 'node:fs/promises';

import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { handle } from '../server/services/router.mjs';

// Nama donatur sengaja berbeda per akun; angka agregat harus sama.
const numeric = d => ({ ...d, topDonors: [] });

test('CRUD kedua akun dan sinkronisasi dashboard', async () => {
    const dir = await mkdtemp(
        join(tmpdir(), 'ss-crud-')
    );

    process.env.SS_DATA_DIR = dir;

    await copyFile(
        'private/seed.json',
        join(dir, 'seed.json')
    );

    const call = (
        path,
        method = 'GET',
        token = '',
        body
    ) =>
        handle(new Request(
            'http://localhost/api/' + path,
            {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    cookie: token
                },
                ...(body === undefined
                    ? {}
                    : { body: JSON.stringify(body) })
            }
        ));

    const login = async (username, password) => {
        const response = await call(
            'login',
            'POST',
            '',
            { username, password }
        );

        assert.equal(response.status, 200);

        return response.headers
            .get('set-cookie')
            .split(';')[0];
    };

    const dashboard = async token =>
        (await call('dashboard', 'GET', token)).json();

    const workspace = async token =>
        (await call('workspace', 'GET', token)).json();

    const create = async (path, token, input) => {
        const result = await call(
            path,
            'POST',
            token,
            input
        );

        assert.equal(result.status, 201);

        return (await result.json()).id;
    };

    try {
        const r = await login(
            'riani',
            '123456'
        );

        const g = await login(
            'galis',
            '123456'
        );

        const before = await dashboard(r);

        const rp = await create('profiles', r, {
            name: 'Test Donatur',
            category: 'personal'
        });

        const gp = await create('profiles', g, {
            name: 'Test Mitra',
            category: 'csr'
        });

        assert.equal(
            (await call('profiles/' + gp, 'PATCH', r, {
                name: 'Forbidden'
            })).status,
            403
        );

        assert.equal(
            (await call('profiles/' + gp, 'PATCH', g, {
                name: 'Mitra Diedit',
                phone: '12345',
                relationship: 'Aktif'
            })).status,
            200
        );

        assert.equal(
            (await workspace(g))
                .profiles.find(p => p.id === gp).name,
            'Mitra Diedit'
        );

        assert.ok(
            !(await workspace(r))
                .profiles.some(p => p.id === gp)
        );

        const base = {
            date: '2026-12-19',
            fund: 'NON AKAD',
            amount: '7000.25',
            note: 'test'
        };

        const rt = await create('transactions', r, {
            ...base,
            profileId: rp,
            category: 'personal',
            receipt: 'CRUD-R'
        });

        const gt = await create('transactions', g, {
            ...base,
            profileId: gp,
            category: 'holding',
            holdingCode: 'H.PDC',
            receipt: 'CRUD-G'
        });

        const afterCreate = await dashboard(r);

        assert.equal(
            afterCreate.totalMinor,
            before.totalMinor + 1400050
        );

        assert.deepEqual(
            numeric(afterCreate),
            numeric(await dashboard(g))
        );

        const edit = {
            ...base,
            profileId: gp,
            category: 'holding',
            holdingCode: 'H.SAIM',
            amount: '12000',
            receipt: 'CRUD-G'
        };

        assert.equal(
            (await call(
                'transactions/' + gt,
                'PATCH',
                r,
                edit
            )).status,
            403
        );

        assert.equal(
            (await call(
                'transactions/' + gt,
                'PATCH',
                g,
                {
                    ...edit,
                    profileId: rp
                }
            )).status,
            403
        );

        assert.equal(
            (await call(
                'transactions/' + gt,
                'PATCH',
                g,
                {
                    ...edit,
                    receipt: 'CRUD-R'
                }
            )).status,
            409
        );

        assert.equal(
            (await call(
                'transactions/' + gt,
                'PATCH',
                g,
                edit
            )).status,
            200
        );

        assert.equal(
            (await workspace(g))
                .transactions.find(t => t.id === gt).rawCategory,
            'H.SAIM'
        );

        assert.equal(
            (await dashboard(r)).totalMinor,
            before.totalMinor + 1900025
        );

        assert.deepEqual(
            numeric(await dashboard(r)),
            numeric(await dashboard(g))
        );

        assert.equal(
            (await call(
                'profiles/' + gp,
                'DELETE',
                g
            )).status,
            409
        );

        assert.equal(
            (await call(
                'transactions/' + gt,
                'DELETE',
                r
            )).status,
            403
        );

        assert.equal(
            (await call(
                'transactions/' + gt,
                'DELETE',
                g
            )).status,
            200
        );

        assert.ok(
            !(await workspace(g))
                .transactions.some(t => t.id === gt)
        );

        assert.equal(
            (await dashboard(r)).totalMinor,
            before.totalMinor + 700025
        );

        assert.equal(
            (await call(
                'profiles/' + gp,
                'DELETE',
                r
            )).status,
            403
        );

        assert.equal(
            (await call(
                'profiles/' + gp,
                'DELETE',
                g
            )).status,
            200
        );

        assert.ok(
            !(await workspace(g))
                .profiles.some(p => p.id === gp)
        );

        assert.equal(
            (await call(
                'transactions/' + rt,
                'DELETE',
                r
            )).status,
            200
        );

        assert.equal(
            (await call(
                'profiles/' + rp,
                'DELETE',
                r
            )).status,
            200
        );

        const after = await dashboard(r);

        assert.equal(after.totalMinor, before.totalMinor);
        assert.equal(after.totalDonors, before.totalDonors);

        assert.equal(
            after.transactionCount,
            before.transactionCount
        );

        assert.deepEqual(numeric(after), numeric(await dashboard(g)));

        const held = (await workspace(g))
            .transactions.find(t =>
                t.review === 'review' &&
                /^2026-\d{2}-\d{2}$/.test(t.date) &&
                t.amountMinor > 0 &&
                t.fund &&
                !/MUTASI|NON TUNAI/i.test(t.fund)
            );

        assert.ok(
            held,
            'Fixture harus memiliki baris review yang bisa diperbaiki'
        );

        const heldUpdate = await call(
            'transactions/' + encodeURIComponent(held.id),
            'PATCH',
            g,
            {
                profileId: held.profileId,
                date: held.date,
                amount: String(held.amountMinor / 100),
                category: held.category,
                receipt: held.receipt,
                fund: held.fund,
                note: 'Koreksi catatan review'
            }
        );

        assert.equal(heldUpdate.status, 200);

        assert.equal(
            (await workspace(g))
                .transactions.find(t => t.id === held.id).review,
            'review'
        );

        assert.equal(
            (await dashboard(g)).totalMinor,
            before.totalMinor
        );

        const state = JSON.parse(
            await readFile(
                join(dir, 'state.json'),
                'utf8'
            )
        );

        assert.ok(
            state.transactions.find(t => t.id === gt).deletedAt
        );

        assert.ok(
            state.profiles.find(p => p.id === gp).deletedAt
        );

        assert.ok(
            state.audit.some(event =>
                event.id === gt &&
                event.action === 'update_transaction' &&
                event.before.amountMinor === 700025
            )
        );

        assert.ok(
            state.audit.some(event =>
                event.id === gt &&
                event.action === 'delete_transaction'
            )
        );

        assert.equal(
            (await call(
                'transactions/' + gt,
                'DELETE',
                ''
            )).status,
            401
        );

    } finally {
        delete process.env.SS_DATA_DIR;

        await rm(dir, {
            recursive: true,
            force: true
        });
    }
});