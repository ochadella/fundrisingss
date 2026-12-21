import { logReminder, setReminderTemplate } from './reminders.mjs';
import { setActor } from '../auth/context.mjs';
import { googleStart, googleCallback } from '../auth/google.mjs';
import { forgotPassword, resetPassword, sendOwnOtp, verifyOwnOtp, verifyResetCode } from '../auth/otp.mjs';
import { timingSafeEqual } from 'node:crypto';
import { autoSheetSync, runSheetSync } from './sheet-sync.mjs';
import { readState } from '../data/store.mjs';
import {
    login,
    getSession,
    cookie,
    ROLES
} from '../auth/session.mjs';

import {
    dashboard,
    workspace,
    donorDirectory,
    moveProfile,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    updateProfile,
    createProfile,
    deleteProfile,
    HttpError
} from './fundraising.mjs';

import { buildExport } from './exporter.mjs';
import { folderRows, folderExport } from './folder.mjs';

import {
    adminOverview,
    setCheckStatus,
    setDecision,
    setAkadType,
    createRole,
    ensureSeeded,
    updateOwnProfile,
    markInboxRead,
    markAuditSeen,
    deleteRole,
    updateRole,
    changeOwnPassword,
    BUILTIN_ROLE_NAMES,
    createUser,
    updateUser,
    deleteUser
} from './admin.mjs';

const json = (value, status = 200, headers = {}) =>
    new Response(JSON.stringify(value), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...headers
        }
    });

const attempts = new Map();

export async function handle(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/?/, '');

    try {
        if (
            request.method !== 'GET' &&
            request.headers.get('origin') &&
            request.headers.get('origin') !== url.origin
        ) {
            return json(
                { error: 'Origin tidak diizinkan.' },
                403
            );
        }

        await ensureSeeded();

        if (path === 'login' && request.method === 'POST') {
            const body = await request.json();

            const key = String(body.username || '')
                .toLowerCase()
                .slice(0, 50);

            const now = Date.now();
            const last = attempts.get(key);

            if (
                last &&
                last.until > now &&
                last.count >= 8
            ) {
                return json({
                    error: 'Terlalu banyak percobaan. Coba lagi dalam 5 menit.'
                }, 429);
            }

            const token = await login(
                body.username,
                body.password
            );

            if (!token) {
                attempts.set(key, {
                    until: last?.until > now
                        ? last.until
                        : now + 300000,

                    count: last?.until > now
                        ? last.count + 1
                        : 1
                });

                return json({
                    error: 'Username atau password salah.'
                }, 401);
            }

            attempts.delete(key);

            return json(
                { ok: true },
                200,
                { 'Set-Cookie': cookie(token) }
            );
        }

        if (path === 'auth/google/start' && request.method === 'GET')
            return googleStart(url);

        if (path === 'auth/google/callback' && request.method === 'GET')
            return googleCallback(request, url);

        if (path === 'auth/forgot' && request.method === 'POST')
            return json(await forgotPassword(await request.json()));

        if (path === 'auth/verify' && request.method === 'POST')
            return json(await verifyResetCode(await request.json()));

        if (path === 'auth/reset' && request.method === 'POST')
            return json(await resetPassword(await request.json()));

        if (path === 'logout' && request.method === 'POST') {
            return json(
                { ok: true },
                200,
                { 'Set-Cookie': cookie('', 0) }
            );
        }

        // Sinkron Google Sheets: dipanggil terjadwal (GitHub Actions) dengan kunci rahasia SYNC_SECRET.
        if (path === 'sync-sheets' && request.method === 'POST') {
            const want = process.env.SYNC_SECRET || '';
            const got = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');

            if (want.length < 16 || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
                return json({ error: 'Tidak diizinkan.' }, 401);
            }

            try {
                return json(await runSheetSync({ apply: url.searchParams.get('dry') !== '1' }));
            } catch (err) {
                console.error('[SINKRON GAGAL]', String(err?.message || err).slice(0, 300));

                return json({ error: String(err?.message || 'Sinkron gagal.').slice(0, 300) }, 502);
            }
        }

        const session = getSession(request);

        if (!session) {
            return json({ error: 'Silakan login.' }, 401);
        }

        // Akun yang dinonaktifkan, dicutikan, atau dihapus admin langsung kehilangan akses.
        const current = await readState();
        const staff = (current.users || []).find(u => u.username === session.user && u.active !== false);

        if (!staff) {
            return json({ error: 'Akun tidak aktif.' }, 401, { 'Set-Cookie': cookie('', 0) });
        }

        // Jenis akses dan nama mengikuti data terbaru, jadi perubahan oleh admin langsung berlaku.
        session.role = staff.scope;
        session.name = staff.name;

        const roleName = Object.hasOwn(ROLES, staff.roleId || '')
            ? (current.builtinRoles?.[staff.roleId]?.name || BUILTIN_ROLE_NAMES[staff.roleId])
            : (current.roles || []).find(r => r.id === staff.roleId)?.name;

        setActor(session);

        if (staff?.mustChange && !['me', 'logout', 'change-password'].includes(path)) {
            return json({ error: 'Ganti password dulu sebelum melanjutkan.', mustChange: true }, 403);
        }

        const realRole = session.role;
        const act = request.headers.get('x-act-as');

        // Admin yang "bekerja sebagai" Individual/Corporate memakai hak akses akun itu;
        // pelaku sebenarnya (admin) tetap tercatat di audit.
        const role = realRole === 'admin' && (act === 'riani' || act === 'galis')
            ? act
            : realRole;

        if (path === 'me' && request.method === 'GET') {
            return json({
                role: realRole,
                user: session.user,
                name: session.name,
                roleName,
                email: staff.email || '',
                phone: staff.phone || '',
                position: staff.position || '',
                lastLoginAt: staff.lastLoginAt || '',
                createdAt: staff.createdAt || '',
                mustChange: Boolean(staff.mustChange),
                auditSeenAt: staff.scope === 'admin' ? staff.auditSeenAt || null : null,
                unread: staff.scope === 'admin' ? (current.audit || []).filter(a => (!staff.auditSeenAt || a.at > staff.auditSeenAt) && a.actor !== session.user).length : 0,
                builtin: false
            });
        }

        if (
            path === 'dashboard' &&
            request.method === 'GET'
        ) {
            const month =
                url.searchParams.get('month') || 'all';

            if (
                month !== 'all' &&
                !/^(0[1-9]|1[0-2])$/.test(month)
            ) {
                throw new HttpError(
                    400,
                    'Bulan tidak valid.'
                );
            }

            return json(await dashboard(month, realRole));
        }

        if (
            path.startsWith('export/') &&
            request.method === 'GET'
        ) {
            const kind = path.slice(7);
            const format =
                url.searchParams.get('format') === 'csv' ? 'csv' : 'xlsx';
            const only = url.searchParams.get('only') === 'review' ? 'review' : 'all';

            if (!['journal', 'rekap'].includes(kind)) {
                throw new HttpError(404, 'Ekspor tidak ditemukan.');
            }

            const file = await buildExport(
                role,
                kind,
                format,
                only
            );

            return new Response(file.body, {
                headers: {
                    'Content-Type': file.type,
                    'Content-Disposition': `attachment; filename="${file.name}"`,
                    'Cache-Control': 'no-store'
                }
            });
        }

        if (/^folder\/[a-z]+(\/export)?$/.test(path) && request.method === 'GET') {
            const [, category, exporting] = path.split('/');
            const month = url.searchParams.get('month') || 'all';

            if (exporting) {
                const file = await folderExport(
                    category,
                    month,
                    url.searchParams.get('format') === 'csv' ? 'csv' : 'xlsx'
                );

                return new Response(file.body, {
                    headers: {
                        'Content-Type': file.type,
                        'Content-Disposition': `attachment; filename="${file.name}"`,
                        'Cache-Control': 'no-store'
                    }
                });
            }

            return json({ rows: await folderRows(category, month) });
        }

        if (path === 'admin' && request.method === 'GET') {
            return json(await adminOverview(realRole));
        }

        if (/^profiles\/[^/]+\/reminder$/.test(path) && request.method === 'POST') {
            return json(await logReminder(role, decodeURIComponent(path.split('/')[1])));
        }

        if (path === 'settings' && request.method === 'PATCH') {
            return json(await setReminderTemplate(realRole, await request.json()));
        }

        if (path === 'profile' && request.method === 'PATCH') {
            return json(await updateOwnProfile(session, await request.json()));
        }

        if (path === 'audit/seen' && request.method === 'POST') {
            return json(await markAuditSeen(realRole, session.user));
        }

        if (path === 'inbox/read' && request.method === 'POST') {
            return json(await markInboxRead(realRole));
        }

        if (path === 'password-otp' && request.method === 'POST') {
            return json(await sendOwnOtp(session));
        }

        if (path === 'password-otp/verify' && request.method === 'POST') {
            return json(await verifyOwnOtp(session, await request.json()));
        }

        if (path === 'change-password' && request.method === 'POST') {
            return json(await changeOwnPassword(session, await request.json()));
        }

        if (path === 'roles' && request.method === 'POST') {
            return json(await createRole(realRole, await request.json()), 201);
        }

        if (/^roles\/[^/]+$/.test(path) && request.method === 'PATCH') {
            return json(await updateRole(realRole, path.split('/')[1], await request.json()));
        }

        if (/^roles\/[^/]+$/.test(path) && request.method === 'DELETE') {
            return json(await deleteRole(realRole, path.split('/')[1]));
        }

        if (path === 'users' && request.method === 'POST') {
            return json(await createUser(realRole, await request.json()), 201);
        }

        if (/^users\/[^/]+$/.test(path) && request.method === 'DELETE') {
            return json(await deleteUser(realRole, path.split('/')[1], session.user));
        }

        if (/^users\/[^/]+$/.test(path) && request.method === 'PATCH') {
            return json(await updateUser(realRole, path.split('/')[1], await request.json()));
        }

        if (path === 'akad-map' && request.method === 'PATCH') {
            return json(await setAkadType(realRole, await request.json()));
        }

        if (
            /^transactions\/[^/]+\/status$/.test(path) &&
            request.method === 'PATCH'
        ) {
            return json(
                await setCheckStatus(
                    role,
                    decodeURIComponent(path.split('/')[1]),
                    await request.json()
                )
            );
        }

        if (
            /^transactions\/[^/]+\/decision$/.test(path) &&
            request.method === 'PATCH'
        ) {
            return json(
                await setDecision(
                    realRole,
                    decodeURIComponent(path.split('/')[1]),
                    await request.json()
                )
            );
        }

        // Dipicu halaman yang sedang terbuka: tarik perubahan terbaru dari Google Sheets (dibatasi jedanya).
        if (path === 'sync-sheets/auto' && request.method === 'POST') {
            return json(await autoSheetSync());
        }

        if (
            path === 'workspace' &&
            request.method === 'GET'
        ) {
            return json(await workspace(role));
        }

        if (path === 'donors' && request.method === 'GET') {
            return json(await donorDirectory());
        }

        if (/^profiles\/[^/]+\/move$/.test(path) && request.method === 'POST') {
            const body = await request.json();
            return json(await moveProfile(role, decodeURIComponent(path.split('/')[1]), body?.kind));
        }

        if (
            path === 'transactions' &&
            request.method === 'POST'
        ) {
            return json(
                await addTransaction(
                    role,
                    await request.json()
                ),
                201
            );
        }

        if (
            path.startsWith('transactions/') &&
            request.method === 'PATCH'
        ) {
            return json(
                await updateTransaction(
                    role,
                    decodeURIComponent(path.slice(13)),
                    await request.json()
                )
            );
        }

        if (
            path.startsWith('transactions/') &&
            request.method === 'DELETE'
        ) {
            return json(
                await deleteTransaction(
                    role,
                    decodeURIComponent(path.slice(13))
                )
            );
        }

        if (
            path === 'profiles' &&
            request.method === 'POST'
        ) {
            return json(
                await createProfile(
                    role,
                    await request.json()
                ),
                201
            );
        }

        if (
            path.startsWith('profiles/') &&
            request.method === 'PATCH'
        ) {
            return json(
                await updateProfile(
                    role,
                    decodeURIComponent(path.slice(9)),
                    await request.json()
                )
            );
        }

        if (
            path.startsWith('profiles/') &&
            request.method === 'DELETE'
        ) {
            return json(
                await deleteProfile(
                    role,
                    decodeURIComponent(path.slice(9))
                )
            );
        }

        return json(
            { error: 'Endpoint tidak ditemukan.' },
            404
        );

    } catch (error) {
        if (error instanceof HttpError) {
            return json(
                { error: error.message },
                error.status
            );
        }

        if (error instanceof SyntaxError) {
            return json(
                { error: 'Payload tidak valid.' },
                400
            );
        }

        console.error('Fundraising API:', error.message);

        return json({
            error: 'Server tidak dapat memproses permintaan.'
        }, 500);
    }
}
