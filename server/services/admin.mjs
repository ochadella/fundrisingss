import { readState, mutate } from '../data/store.mjs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { currentActor } from '../auth/context.mjs';
import { hashPassword, ROLES } from '../auth/session.mjs';
import { HttpError } from './fundraising.mjs';
import { verifyOtp, passwordProblem } from '../auth/otp.mjs';

export const CHECK_STATUSES = ['perlu_dicek', 'diproses', 'selesai'];

// Jenis dana standar untuk memetakan nilai kolom AKAD yang campur aduk.
export const AKAD_TYPES = [
    'Zakat',
    'Infak / Sedekah',
    'Program / Campaign',
    'Platform donasi',
    'Non-akad / Umum',
    'Mutasi / Non-tunai',
    'Lainnya'
];

const active = row => !row.deletedAt;

const requireAdmin = role => {
    if (role !== 'admin') {
        throw new HttpError(403, 'Hanya admin yang dapat melakukan ini.');
    }
};

function audit(state, role, action, id, before) {
    state.audit ??= [];
    const who = currentActor();

    state.audit.push({
        role,
        ...(who ? { actor: who.user, actorName: who.name } : {}),
        action,
        id,
        at: new Date().toISOString(),
        ...(before ? { before: structuredClone(before) } : {})
    });
}

export async function adminOverview(role) {
    requireAdmin(role);

    const state = await readState();
    const map = state.akadMap || {};
    const groups = new Map();

    for (const t of state.transactions.filter(active)) {
        const key = (t.fund || '(KOSONG)').trim().toUpperCase();
        const g = groups.get(key) || { fund: key, count: 0, amountMinor: 0 };

        g.count++;
        g.amountMinor += t.amountMinor || 0;
        groups.set(key, g);
    }

    const rows = new Map();
    const profiles = new Map(state.profiles.map(p => [p.id, p]));

    for (const t of state.transactions) rows.set(t.id, { kind: 'transaction', row: t });
    for (const p of state.profiles) rows.set(p.id, { kind: 'profile', row: p });

    const KEYS = ['name', 'amountMinor', 'date', 'category', 'fund', 'note', 'relationship', 'checkStatus', 'review', 'receipt', 'phone', 'address'];
    const pick = obj => Object.fromEntries(KEYS.filter(k => obj && obj[k] !== undefined && obj[k] !== '').map(k => [k, obj[k]]));

    const log = state.audit || [];

    const entries = log.slice(-500).reverse().map(a => {
        const hit = rows.get(a.id);
        const profile = hit?.kind === 'transaction' ? profiles.get(hit.row.profileId) : hit?.row;
        const now = hit ? pick(hit.row) : null;
        const before = a.before ? pick(a.before) : null;

        // Hanya bidang yang benar-benar berubah yang ditampilkan.
        const changes = a.changes ? a.changes : before && now
            ? Object.keys(before).filter(k => before[k] !== now[k]).map(k => ({ field: k, before: before[k], after: now[k] ?? null }))
            : [];

        return {
            at: a.at,
            action: a.action,
            id: a.id,
            role: a.role,
            actor: a.actor || a.role,
            actorName: a.actorName || ROLES[a.role] || a.role,
            label: profile?.name || hit?.row?.name || a.label || '',
            amountMinor: hit?.kind === 'transaction' ? hit.row.amountMinor : null,
            date: hit?.kind === 'transaction' ? hit.row.date : null,
            changes
        };
    });

    const people = new Map();

    for (const a of log) {
        const key = a.actor || a.role;
        const p = people.get(key) || { actor: key, name: a.actorName || ROLES[a.role] || key, role: a.role, count: 0, lastAt: '', lastAction: '' };

        p.count++;
        if (a.at >= p.lastAt) { p.lastAt = a.at; p.lastAction = a.action; }
        people.set(key, p);
    }

    return {
        akadTypes: AKAD_TYPES,
        akad: [...groups.values()]
            .sort((a, b) => b.amountMinor - a.amountMinor)
            .map(g => ({ ...g, type: map[g.fund] || '' })),
        audit: entries,
        activity: [...people.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt)),
        users: (state.users || []).map(({ hash, salt, ...u }) => ({
            ...u,
            status: u.status || (u.active === false ? 'inactive' : 'active'),
            roleId: u.roleId || u.scope,
            roleName: roleNameOf(state, u)
        })),
        inbox: (state.inbox || []).slice(-40).reverse(),
        unread: (state.inbox || []).filter(i => !i.read).length,
        roles: [
            ...Object.entries(BUILTIN_ROLE_NAMES).map(([id, name]) => ({
                id, name: state.builtinRoles?.[id]?.name || name, base: id, builtin: true, status: 'active',
                users: (state.users || []).filter(u => (u.roleId || u.scope) === id).length
            })),
            ...(state.roles || []).map(r => ({
                ...r, builtin: false, status: r.status || 'active',
                users: (state.users || []).filter(u => u.roleId === r.id).length
            }))
        ]
    };
}

const USERNAME = /^[a-z0-9._-]{3,30}$/;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const BUILTIN_ROLE_NAMES = { riani: 'Individual', galis: 'Corporate', admin: 'Admin' };

function allRoleNames(state, exceptId) {
    return [
        ...Object.keys(BUILTIN_ROLE_NAMES).filter(id => id !== exceptId).map(id => state.builtinRoles?.[id]?.name || BUILTIN_ROLE_NAMES[id]),
        ...(state.roles || []).filter(r => r.id !== exceptId).map(r => r.name)
    ];
}

function roleNameOf(state, user) {
    const id = user.roleId || user.scope;

    if (Object.hasOwn(BUILTIN_ROLE_NAMES, id)) return state.builtinRoles?.[id]?.name || BUILTIN_ROLE_NAMES[id];

    return (state.roles || []).find(r => r.id === id)?.name || 'Peran dihapus';
}

function resolveRole(state, roleId) {
    if (Object.hasOwn(BUILTIN_ROLE_NAMES, roleId)) return { id: roleId, scope: roleId };

    const found = (state.roles || []).find(r => r.id === roleId);

    if (!found) throw new HttpError(400, 'Pilih peran yang valid.');

    return { id: found.id, scope: found.base };
}

export async function createUser(role, input) {
    requireAdmin(role);

    const name = String(input.name || '').trim();
    const username = String(input.username || '').trim().toLowerCase();
    const email = String(input.email || '').trim().toLowerCase();
    const password = String(input.password || '');
    const roleId = String(input.roleId || input.scope || '');

    if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Nama 2–60 karakter.');
    if (!USERNAME.test(username)) throw new HttpError(400, 'Username 3–30 karakter: huruf kecil, angka, titik, strip, atau garis bawah.');
    if (!email) throw new HttpError(400, 'Email wajib diisi. Email dipakai untuk login Google dan kode OTP.');
    if (!EMAIL.test(email)) throw new HttpError(400, 'Format email tidak valid.');
    if (password.length < 6 || password.length > 128) throw new HttpError(400, 'Password awal minimal 6 karakter. Orangnya akan diminta menggantinya saat login pertama.');

    return mutate(state => {
        state.users ??= [];

        if (state.users.some(u => u.username === username)) throw new HttpError(409, 'Username sudah dipakai.');
        if (email && state.users.some(u => u.email === email)) throw new HttpError(409, 'Email sudah dipakai akun lain.');

        const picked = resolveRole(state, roleId);
        const salt = randomBytes(16).toString('hex');
        const user = {
            id: 'usr-' + randomBytes(5).toString('hex'),
            username, name, email, phone: '', position: '',
            scope: picked.scope,
            roleId: picked.id,
            salt,
            hash: hashPassword(password, salt),
            active: true,
            mustChange: true,
            resetCount: 0,
            createdAt: new Date().toISOString()
        };

        state.users.push(user);
        audit(state, role, 'create_user', user.id);

        return { ok: true, id: user.id };
    });
}

const isActiveAdmin = u => u.scope === 'admin' && (u.status || (u.active === false ? 'inactive' : 'active')) === 'active';
const otherActiveAdmins = (state, id) => (state.users || []).filter(u => u.id !== id && isActiveAdmin(u)).length;
const LAST_ADMIN = 'Harus ada minimal satu admin yang aktif. Buat atau aktifkan admin lain dulu.';

const PROFILE_LABELS = { name: 'Nama', email: 'Email', phone: 'No. WhatsApp', position: 'Jabatan' };

// Menerapkan perubahan profil dan mengembalikan daftar yang benar-benar berubah.
function applyProfile(state, user, input) {
    const changes = [];
    const set = (field, value) => {
        if ((user[field] || '') !== value) {
            changes.push({ field, label: PROFILE_LABELS[field], from: user[field] || '', to: value });
            user[field] = value;
        }
    };

    if (typeof input.name === 'string') {
        const name = input.name.trim();

        if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Nama 2–60 karakter.');

        set('name', name);
    }

    if (typeof input.email === 'string') {
        const email = input.email.trim().toLowerCase();

        if (!email && user.email) throw new HttpError(400, 'Email tidak boleh dikosongkan. Ganti dengan email lain yang aktif.');
        if (email && !EMAIL.test(email)) throw new HttpError(400, 'Format email tidak valid.');
        if (email && (state.users || []).some(u => u.id !== user.id && u.email === email)) throw new HttpError(409, 'Email sudah dipakai akun lain.');

        set('email', email);
    }

    if (typeof input.phone === 'string') {
        const phone = input.phone.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').replace(/[\u00A0\u2007\u202F]/g, ' ').replace(/\s+/g, ' ').trim();

        if (phone && !/^\+?[0-9][0-9 .\-]{6,18}$/.test(phone)) throw new HttpError(400, 'No. WhatsApp tidak valid. Contoh: 0812 3456 7890.');

        set('phone', phone);
    }

    if (typeof input.position === 'string') {
        const position = input.position.trim();

        if (position.length > 60) throw new HttpError(400, 'Jabatan maksimal 60 karakter.');

        set('position', position);
    }

    return changes;
}

export async function updateUser(role, id, input) {
    requireAdmin(role);

    return mutate(state => {
        const user = (state.users || []).find(u => u.id === id);

        if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');

        const currentStatus = user.status || (user.active === false ? 'inactive' : 'active');
        const nextStatus = ['active', 'leave', 'inactive', 'resigned'].includes(input.status)
            ? input.status
            : typeof input.active === 'boolean' ? (input.active ? 'active' : 'inactive') : currentStatus;
        const nextScope = typeof input.roleId === 'string' ? resolveRole(state, input.roleId).scope : user.scope;

        if (isActiveAdmin(user) && (nextStatus !== 'active' || nextScope !== 'admin') && !otherActiveAdmins(state, user.id)) {
            throw new HttpError(400, LAST_ADMIN);
        }

        if (typeof input.username === 'string') {
            const username = input.username.trim().toLowerCase();

            if (!USERNAME.test(username)) throw new HttpError(400, 'Username 3–30 karakter: huruf kecil, angka, titik, strip, atau garis bawah.');
            if (state.users.some(u => u.id !== user.id && u.username === username)) throw new HttpError(409, 'Username sudah dipakai.');

            user.username = username;
        }

        applyProfile(state, user, input);

        user.status = nextStatus;
        user.active = nextStatus === 'active';

        if (typeof input.roleId === 'string') {
            const picked = resolveRole(state, input.roleId);

            user.roleId = picked.id;
            user.scope = picked.scope;
        }

        if (input.password !== undefined) {
            const password = String(input.password);

            if (password.length < 6 || password.length > 128) throw new HttpError(400, 'Password sementara minimal 6 karakter.');

            user.salt = randomBytes(16).toString('hex');
            user.hash = hashPassword(password, user.salt);
            user.mustChange = true;
            user.resetCount = (user.resetCount || 0) + 1;
        }

        audit(state, role, input.password !== undefined ? 'reset_password' : user.active ? 'update_user' : 'disable_user', user.id);

        return { ok: true };
    });
}

// Profil sendiri: perubahan dicatat dan masuk ke kotak masuk admin. Password tidak pernah lewat sini.
export async function updateOwnProfile(session, input) {
    return mutate(state => {
        const user = (state.users || []).find(u => u.username === session.user);

        if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');

        const changes = applyProfile(state, user, { name: input?.name, email: input?.email, phone: input?.phone, position: input?.position });

        if (changes.length) {
            state.inbox ??= [];
            state.inbox.push({
                id: 'ntf-' + randomBytes(4).toString('hex'),
                at: new Date().toISOString(),
                kind: 'profile',
                userId: user.id,
                username: user.username,
                name: user.name,
                changes,
                read: false
            });

            if (state.inbox.length > 200) state.inbox.splice(0, state.inbox.length - 200);

            audit(state, session.role, 'update_own_profile', user.id);

            // Rincian yang berubah ikut tercatat di Pantau aktivitas.
            const entry = state.audit.at(-1);
            entry.label = user.name;
            entry.changes = changes.map(c => ({ field: c.label || c.field, before: c.from, after: c.to }));
        }

        return { ok: true, changed: changes.length };
    });
}

export async function markAuditSeen(role, username) {
    requireAdmin(role);

    return mutate(state => {
        const user = (state.users || []).find(u => u.username === username);

        if (user) user.auditSeenAt = new Date().toISOString();

        return { ok: true };
    });
}

export async function markInboxRead(role) {
    requireAdmin(role);

    return mutate(state => {
        for (const item of state.inbox || []) item.read = true;

        return { ok: true };
    });
}

// Semua akun (termasuk Riani, Galis, Admin) disimpan sebagai akun biasa; tidak ada akun bawaan.
export async function ensureSeeded() {
    if ((await readState()).accountsSeeded) return;

    const cloudMode = Boolean(process.env.VERCEL || process.env.SUPABASE_URL);
    const passwords = Object.fromEntries(Object.keys(ROLES).map(n => [n, process.env[n.toUpperCase() + '_PASSWORD'] || '123456']));

    if (cloudMode && (
        Object.values(passwords).some(p => p.length < 12 || ['123456', 'RianiDemo2026!', 'GalisDemo2026!'].includes(p)) ||
        new Set(Object.values(passwords)).size < 3
    )) {
        throw new Error('Password akun cloud wajib unik dan minimal 12 karakter.');
    }

    await mutate(state => {
        if (state.accountsSeeded) return;

        state.users ??= [];

        for (const username of Object.keys(ROLES)) {
            if (state.users.some(u => u.username === username)) continue;

            const o = state.builtinUsers?.[username] || {};

            if (o.removed) continue;

            const salt = randomBytes(16).toString('hex');
            const status = o.status || 'active';

            state.users.push({
                id: username, username,
                name: o.name || ROLES[username],
                email: o.email || '', phone: '', position: '',
                scope: username, roleId: username,
                salt, hash: hashPassword(passwords[username], salt),
                active: status === 'active', status,
                mustChange: false, resetCount: 0,
                createdAt: new Date().toISOString()
            });
        }

        state.accountsSeeded = true;
    });
}

export async function setCheckStatus(role, id, input) {
    const status = input?.checkStatus;

    if (!CHECK_STATUSES.includes(status)) {
        throw new HttpError(400, 'Status pengecekan tidak valid.');
    }

    return mutate(state => {
        const tx = state.transactions.find(t => t.id === id && active(t));

        if (!tx || (role !== 'admin' && tx.owner !== role)) {
            throw new HttpError(403, 'Transaksi tidak tersedia untuk akun ini.');
        }

        audit(state, role, 'check_status', id, { checkStatus: tx.checkStatus });
        tx.checkStatus = status;
        tx.checkedBy = role;
        tx.checkedAt = new Date().toISOString();

        return { ok: true };
    });
}

export async function setDecision(role, id, input) {
    requireAdmin(role);

    const decision = input?.decision;

    if (!['include', 'reopen'].includes(decision)) {
        throw new HttpError(400, 'Keputusan tidak valid.');
    }

    return mutate(state => {
        const tx = state.transactions.find(t => t.id === id && active(t));

        if (!tx) throw new HttpError(404, 'Transaksi tidak ditemukan.');

        if (
            decision === 'include' &&
            (
                !(tx.amountMinor > 0) ||
                !String(tx.date || '').startsWith('2026-')
            )
        ) {
            throw new HttpError(
                400,
                'Nominal atau tanggal belum valid. Perbaiki datanya dulu sebelum masuk rekap.'
            );
        }

        audit(state, role, 'decision_' + decision, id, { review: tx.review });

        tx.review = decision === 'include' ? 'included' : 'review';
        tx.decidedBy = role;
        tx.decidedAt = new Date().toISOString();

        if (decision === 'include') tx.checkStatus = 'selesai';

        return { ok: true };
    });
}

export async function setAkadType(role, input) {
    requireAdmin(role);

    const fund = String(input?.fund || '').trim().toUpperCase().slice(0, 120);
    const type = String(input?.type ?? '');

    if (!fund || (type && !AKAD_TYPES.includes(type))) {
        throw new HttpError(400, 'Pemetaan akad tidak valid.');
    }

    return mutate(state => {
        state.akadMap ??= {};

        audit(state, role, 'akad_map', fund, { type: state.akadMap[fund] });

        if (type) state.akadMap[fund] = type;
        else delete state.akadMap[fund];

        return { ok: true };
    });
}

export async function deleteUser(role, id, selfUsername) {
    requireAdmin(role);

    return mutate(state => {
        const index = (state.users || []).findIndex(u => u.id === id);

        if (index < 0) throw new HttpError(404, 'Akun tidak ditemukan.');

        const user = state.users[index];

        if (user.username === selfUsername) throw new HttpError(400, 'Anda tidak bisa menghapus akun yang sedang dipakai.');
        if (isActiveAdmin(user) && !otherActiveAdmins(state, user.id)) throw new HttpError(400, LAST_ADMIN);

        // Riwayat audit tetap menyimpan nama akun ini, jadi jejak lama tidak hilang.
        state.users.splice(index, 1);
        audit(state, role, 'delete_user', id);

        return { ok: true };
    });
}

export async function createRole(role, input) {
    requireAdmin(role);

    const name = String(input?.name || '').trim();
    const base = input?.base;

    if (name.length < 2 || name.length > 40) throw new HttpError(400, 'Nama peran 2–40 karakter.');
    if (!['riani', 'galis', 'admin'].includes(base)) throw new HttpError(400, 'Pilih akses dasar peran ini.');

    return mutate(state => {
        state.roles ??= [];

        const taken = allRoleNames(state)
            .some(n => n.toLowerCase() === name.toLowerCase());

        if (taken) throw new HttpError(409, 'Nama peran itu sudah ada.');

        const created = { id: 'rol-' + randomBytes(4).toString('hex'), name, base, createdAt: new Date().toISOString() };

        state.roles.push(created);
        audit(state, role, 'create_role', created.id);

        return { ok: true, id: created.id };
    });
}

export async function deleteRole(role, id) {
    requireAdmin(role);

    return mutate(state => {
        const index = (state.roles || []).findIndex(r => r.id === id);

        if (Object.hasOwn(BUILTIN_ROLE_NAMES, id)) throw new HttpError(400, 'Peran Individual, Corporate, dan Admin menentukan tingkat akses sistem sehingga tidak bisa dihapus. Namanya boleh diubah.');

        if (index < 0) throw new HttpError(404, 'Peran tidak ditemukan.');

        const using = (state.users || []).filter(u => u.roleId === id).length;

        if (using) throw new HttpError(409, `Peran ini masih dipakai ${using} akun. Pindahkan akunnya dulu.`);

        state.roles.splice(index, 1);
        audit(state, role, 'delete_role', id);

        return { ok: true };
    });
}

export async function changeOwnPassword(session, input) {
    if (!session) throw new HttpError(401, 'Silakan login.');

    const current = String(input?.current || '');
    const next = String(input?.next || '');
    const problem = passwordProblem(next, current);

    if (problem) throw new HttpError(400, problem);

    const result = await mutate(state => {
        const user = (state.users || []).find(u => u.username === session.user);

        if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');

        const a = Buffer.from(hashPassword(current, user.salt));
        const b = Buffer.from(user.hash);

        if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(400, 'Password saat ini salah.');

        // Password sementara dari admin boleh diganti tanpa OTP; selain itu wajib kode dari email.
        if (!user.mustChange) {
            const bad = verifyOtp(state, user, 'password', input?.code);

            if (bad) return { otpError: bad };
        }

        user.salt = randomBytes(16).toString('hex');
        user.hash = hashPassword(next, user.salt);
        user.mustChange = false;
        user.passwordChangedAt = new Date().toISOString();

        audit(state, session.role, 'change_password', user.id);

        return { ok: true };
    });

    if (result.otpError) throw new HttpError(400, result.otpError);

    return { ok: true };
}

export async function updateRole(role, id, input) {
    requireAdmin(role);

    return mutate(state => {
        if (Object.hasOwn(BUILTIN_ROLE_NAMES, id)) {
            const name = String(input.name || '').trim();

            if (name.length < 2 || name.length > 40) throw new HttpError(400, 'Nama peran 2–40 karakter.');
            if (allRoleNames(state, id).some(n => n.toLowerCase() === name.toLowerCase())) throw new HttpError(409, 'Nama peran itu sudah ada.');

            state.builtinRoles ??= {};
            state.builtinRoles[id] = { name };
            audit(state, role, 'update_role', id);

            return { ok: true };
        }

        const found = (state.roles || []).find(r => r.id === id);

        if (!found) throw new HttpError(404, 'Peran tidak ditemukan.');

        if (typeof input.name === 'string') {
            const name = input.name.trim();

            if (name.length < 2 || name.length > 40) throw new HttpError(400, 'Nama peran 2–40 karakter.');

            const taken = allRoleNames(state, id)
                .some(n => n.toLowerCase() === name.toLowerCase());

            if (taken) throw new HttpError(409, 'Nama peran itu sudah ada.');

            found.name = name;
        }

        if (input.base !== undefined) {
            if (!['riani', 'galis', 'admin'].includes(input.base)) throw new HttpError(400, 'Pilih akses dasar peran ini.');

            found.base = input.base;

            // Akun yang memakai peran ini ikut mendapat akses dasar yang baru.
            for (const u of state.users || []) if (u.roleId === id) u.scope = input.base;
        }

        if (['active', 'inactive'].includes(input.status)) found.status = input.status;

        audit(state, role, 'update_role', id);

        return { ok: true };
    });
}
