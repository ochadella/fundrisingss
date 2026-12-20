import { DEFAULT_TEMPLATE } from './template.mjs';
import { currentActor } from '../auth/context.mjs';
import { randomUUID } from 'node:crypto';
import { readState, mutate } from '../data/store.mjs';
import { buildDashboard } from './dashboard.mjs';
import { HOLDING_CODES } from '../../lib/holding.mjs';

export const CATEGORIES = [
    'personal',
    'csr',
    'holding',
    'event',
    'pitching',
    'unassigned'
];

export const allowed = role =>
    role === 'riani'
        ? ['personal', 'event', 'pitching']
        : role === 'galis'
            ? ['csr', 'holding', 'event', 'pitching']
            : [];

export class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const text = (value, max = 250) =>
    typeof value === 'string'
        ? value.trim().slice(0, max)
        : '';

const validDate = value =>
    /^2026-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;

const total = rows =>
    rows.reduce((sum, row) => sum + (row.amountMinor || 0), 0);

const active = row => !row.deletedAt;

const receiptKey = value =>
    text(value).toUpperCase();

function audit(state, role, action, id, before) {
    state.audit ??= [];

    const who = currentActor();

    state.audit.push({
        role,
        ...(who ? { actor: who.user, actorName: who.name } : {}),
        action,
        id,
        at: new Date().toISOString(),
        ...(before
            ? { before: structuredClone(before) }
            : {})
    });
}

function owned(rows, id, role, label) {
    const row = rows.find(item => item.id === id);

    if (!row || row.owner !== role || !active(row)) {
        throw new HttpError(
            403,
            label + ' tidak tersedia untuk akun ini.'
        );
    }

    return row;
}

function transactionFields(role, input, previous) {
    if (!input || typeof input !== 'object') {
        throw new HttpError(400, 'Input tidak valid.');
    }

    const category = text(input.category);

    if (!allowed(role).includes(category)) {
        throw new HttpError(
            403,
            'Kategori bukan hak akses akun ini.'
        );
    }

    const date = text(input.date);
    const fund = text(input.fund);
    const bank = text(input.bank);
    const receipt = text(input.receipt);
    const note = text(input.note, 1000);
    const amount = String(input.amount ?? '').trim();
    const amountMinor = Math.round(Number(amount) * 100);

    const holdingCode = text(input.holdingCode).toUpperCase();

    if (
        holdingCode &&
        (
            category !== 'holding' ||
            !HOLDING_CODES.includes(holdingCode)
        )
    ) {
        throw new HttpError(
            400,
            'Rincian holding tidak valid.'
        );
    }

    if (
        !validDate(date) ||
        !fund ||
        !/^\d+(?:\.\d{1,2})?$/.test(amount) ||
        !Number.isSafeInteger(amountMinor) ||
        amountMinor <= 0 ||
        amountMinor > 1e14
    ) {
        throw new HttpError(
            400,
            'Tanggal 2026, akad, dan nominal positif wajib valid.'
        );
    }

    if (
        /MUTASI|NON TUNAI/i.test(fund) &&
        (!previous || previous.fund !== fund)
    ) {
        throw new HttpError(
            400,
            'Mutasi/non tunai memerlukan rekonsiliasi Finance.'
        );
    }

    const rawCategory = category === 'holding'
        ? holdingCode ||
          (
              previous?.category === 'holding'
                  ? previous.rawCategory
                  : category
          )
        : previous?.category === category
            ? previous.rawCategory || category
            : category;

    return {
        date,
        receipt,
        fund,
        bank,
        note,
        amountMinor,
        category,
        rawCategory
    };
}

function checkReceipt(state, receipt, previous) {
    const key = receiptKey(receipt);

    if (
        key &&
        key !== receiptKey(previous?.receipt) &&
        state.transactions.some(transaction =>
            active(transaction) &&
            transaction.id !== previous?.id &&
            receiptKey(transaction.receipt) === key
        )
    ) {
        throw new HttpError(
            409,
            'Kwitansi sudah tercatat. Periksa jurnal sebelum menginput ulang.'
        );
    }
}

function applyProfileFields(role, profile, input) {
    if (!input || typeof input !== 'object') {
        throw new HttpError(400, 'Input tidak valid.');
    }

    if (typeof input.name === 'string') {
        const name = text(input.name);

        if (!name) {
            throw new HttpError(400, 'Nama wajib diisi.');
        }

        profile.name = name;
    }

    for (const key of ['phone', 'address', 'interest', 'note']) {
        if (typeof input[key] === 'string') {
            profile[key] = text(
                input[key],
                key === 'note' ? 1000 : 250
            );
        }
    }

    if (typeof input.category === 'string') {
        const category = text(input.category);

        if (!allowed(role).includes(category)) {
            throw new HttpError(
                403,
                'Kategori bukan hak akses akun ini.'
            );
        }

        profile.categoryHint = category;
    }

    const statuses = role === 'riani'
        ? [
            'Belum dinilai',
            'Baru',
            'Aktif',
            'Loyal',
            'Tidak aktif',
            'Prospek'
        ]
        : [
            'Belum dinilai',
            'Aktif',
            'Tidak aktif',
            'Prospek',
            'Negosiasi'
        ];

    if (typeof input.archived === 'boolean') {
        if (input.archived) {
            profile.archivedAt = new Date().toISOString();
        } else {
            delete profile.archivedAt;
        }
    }

    if (typeof input.relationship === 'string') {
        if (!statuses.includes(input.relationship)) {
            throw new HttpError(
                400,
                'Status hubungan tidak valid.'
            );
        }

        profile.relationship = input.relationship;
    }
}

export async function dashboard(month = 'all', role = null) {
    return buildDashboard(
        await readState(),
        month,
        CATEGORIES,
        role
    );
}

export async function workspace(role) {
    const state = await readState();
    const categories = allowed(role);

    const isAdmin = role === 'admin';

    const transactions = state.transactions.filter(transaction =>
        active(transaction) &&
        (
            isAdmin ||
            (
                transaction.owner === role &&
                categories.includes(transaction.category)
            )
        )
    );

    const lastReminder = new Map();

    for (const r of state.reminders || []) {
        if (!lastReminder.get(r.profileId) || r.at > lastReminder.get(r.profileId)) {
            lastReminder.set(r.profileId, r.at);
        }
    }

    const profiles = state.profiles
        .filter(profile =>
            active(profile) && (isAdmin || profile.owner === role)
        )
        .map(profile => {
            const rows = transactions.filter(transaction =>
                transaction.profileId === profile.id
            );

            const good = rows.filter(transaction =>
                transaction.review === 'included'
            );

            const dates = good.map(row => row.date).sort();

            return {
                ...profile,
                totalMinor: total(good),
                count: good.length,
                last: dates.at(-1) || '',
                lastReminderAt: lastReminder.get(profile.id) || '',
                funds: [
                    ...new Set(
                        good.map(row => row.fund).filter(Boolean)
                    )
                ],
                categories: [
                    ...new Set([
                        ...rows.map(row => row.category),
                        ...(profile.categoryHint
                            ? [profile.categoryHint]
                            : [])
                    ])
                ]
            };
        });

    return {
        transactions,
        profiles,
        reminderTemplate: state.settings?.reminderTemplate || DEFAULT_TEMPLATE,
        version: state.version
    };
}

export async function addTransaction(role, input) {
    const fields = transactionFields(role, input);
    const name = text(input.name);

    if (!input.profileId && !name) {
        throw new HttpError(
            400,
            'Pilih profil atau isi nama donatur.'
        );
    }

    return mutate(state => {
        checkReceipt(state, fields.receipt);

        let profile;

        if (input.profileId) {
            profile = owned(
                state.profiles,
                input.profileId,
                role,
                'Profil'
            );
        } else {
            profile = {
                id: randomUUID(),
                sourceId: '',
                name,
                owner: role,
                phone: '',
                address: '',
                note: '',
                interest: '',
                relationship: 'Belum dinilai',
                categoryHint: fields.category
            };

            state.profiles.push(profile);

            audit(
                state,
                role,
                'create_profile',
                profile.id
            );
        }

        const id = randomUUID();

        state.transactions.push({
            id,
            profileId: profile.id,
            ...fields,
            owner: role,
            rawStatus: 'MASUK',
            rawMutation: '',
            review: 'included',
            flags: fields.receipt
                ? []
                : ['kwitansi_kosong'],
            blockingFlags: [],
            sourceRow: null,
            createdBy: role
        });

        audit(state, role, 'create_transaction', id);

        return { id };
    });
}

export async function updateTransaction(role, id, input) {
    return mutate(state => {
        const transaction = owned(
            state.transactions,
            id,
            role,
            'Transaksi'
        );

        if (!allowed(role).includes(transaction.category)) {
            throw new HttpError(
                403,
                'Kategori bukan hak akses akun ini.'
            );
        }

        const fields = transactionFields(
            role,
            input,
            transaction
        );

        const profile = owned(
            state.profiles,
            input.profileId || transaction.profileId,
            role,
            'Profil'
        );

        checkReceipt(
            state,
            fields.receipt,
            transaction
        );

        audit(
            state,
            role,
            'update_transaction',
            id,
            transaction
        );

        const flags = (transaction.flags || [])
            .filter(flag => flag !== 'kwitansi_kosong');

        if (!fields.receipt) {
            flags.push('kwitansi_kosong');
        }

        Object.assign(transaction, fields, {
            profileId: profile.id,
            flags,
            updatedAt: new Date().toISOString(),
            updatedBy: role
        });

        return { id };
    });
}

export async function deleteTransaction(role, id) {
    return mutate(state => {
        const transaction = owned(
            state.transactions,
            id,
            role,
            'Transaksi'
        );

        if (!allowed(role).includes(transaction.category)) {
            throw new HttpError(
                403,
                'Kategori bukan hak akses akun ini.'
            );
        }

        audit(
            state,
            role,
            'delete_transaction',
            id,
            transaction
        );

        transaction.deletedAt = new Date().toISOString();
        transaction.deletedBy = role;

        return { ok: true };
    });
}

export async function updateProfile(role, id, input) {
    return mutate(state => {
        const profile = owned(
            state.profiles,
            id,
            role,
            'Profil'
        );

        audit(
            state,
            role,
            'update_profile',
            id,
            profile
        );

        applyProfileFields(role, profile, input);

        profile.updatedAt = new Date().toISOString();

        return { ok: true };
    });
}

export async function createProfile(role, input) {
    if (!input || typeof input !== 'object') {
        throw new HttpError(400, 'Input tidak valid.');
    }

    const name = text(input.name);
    const kind = text(input.kind);
    const byKind = kind === 'personal' || kind === 'perusahaan';
    const owner = byKind ? (kind === 'personal' ? 'riani' : 'galis') : role;
    const category = byKind
        ? (kind === 'personal' ? 'personal' : (text(input.category) === 'holding' ? 'holding' : 'csr'))
        : text(input.category);

    if (byKind && !['riani', 'galis', 'admin'].includes(role)) {
        throw new HttpError(403, 'Akun ini tidak bisa menambah donatur.');
    }

    if (!byKind && !allowed(role).includes(category)) {
        throw new HttpError(
            403,
            'Kategori bukan hak akses akun ini.'
        );
    }

    if (!name) {
        throw new HttpError(400, 'Nama wajib diisi.');
    }

    return mutate(state => {
        const id = randomUUID();

        const profile = {
            id,
            sourceId: '',
            name,
            owner,
            phone: '',
            address: '',
            interest: '',
            note: '',
            relationship: 'Prospek',
            categoryHint: category
        };

        applyProfileFields(owner, profile, { ...input, category });

        state.profiles.push(profile);

        audit(state, role, 'create_profile', id);

        return { id };
    });
}

export async function deleteProfile(role, id) {
    return mutate(state => {
        const profile = owned(
            state.profiles,
            id,
            role,
            'Profil'
        );

        if (
            state.transactions.some(transaction =>
                active(transaction) &&
                transaction.profileId === profile.id
            )
        ) {
            throw new HttpError(
                409,
                'Profil masih memiliki transaksi aktif. Arsipkan atau pindahkan transaksinya terlebih dahulu.'
            );
        }

        audit(
            state,
            role,
            'delete_profile',
            id,
            profile
        );

        profile.deletedAt = new Date().toISOString();
        profile.deletedBy = role;

        return { ok: true };
    });
}


// Daftar donatur bersama: semua donatur (personal dan perusahaan) dari kedua pemegang.
export async function donorDirectory() {
    const state = await readState();

    const rows = state.transactions.filter(
        transaction => active(transaction) && transaction.review === 'included'
    );

    const profiles = state.profiles
        .filter(profile => active(profile) && !profile.archivedAt)
        .map(profile => {
            const mine = rows.filter(row => row.profileId === profile.id);
            const dates = mine.map(row => row.date).sort();

            return {
                id: profile.id,
                sourceId: profile.sourceId || '',
                name: profile.name,
                owner: profile.owner,
                kind: profile.owner === 'galis' ? 'perusahaan' : profile.owner === 'riani' ? 'personal' : 'belum',
                phone: profile.phone || '',
                address: profile.address || '',
                interest: profile.interest || '',
                relationship: profile.relationship || '',
                count: mine.length,
                last: dates.at(-1) || '',
                totalMinor: total(mine),
                funds: [...new Set(mine.map(row => row.fund).filter(Boolean))]
            };
        })
        .sort((a, b) => b.totalMinor - a.totalMinor);

    return { profiles };
}

// Pindah jenis donatur (personal <-> perusahaan) beserta riwayat transaksinya.
export async function moveProfile(role, id, kind) {
    if (!['riani', 'galis', 'admin'].includes(role)) {
        throw new HttpError(403, 'Akun ini tidak bisa mengubah jenis donatur.');
    }

    if (kind !== 'personal' && kind !== 'perusahaan') {
        throw new HttpError(400, 'Jenis donatur tidak valid.');
    }

    return mutate(state => {
        const profile = state.profiles.find(item => item.id === id && active(item));

        if (!profile) {
            throw new HttpError(404, 'Donatur tidak ditemukan.');
        }

        const owner = kind === 'personal' ? 'riani' : 'galis';

        if (profile.owner === owner) {
            return { ok: true, unchanged: true };
        }

        audit(state, role, 'move_profile', id, profile);

        profile.owner = owner;
        profile.categoryHint = kind === 'personal'
            ? 'personal'
            : profile.categoryHint === 'holding' ? 'holding' : 'csr';
        profile.updatedAt = new Date().toISOString();

        for (const transaction of state.transactions) {
            if (transaction.profileId !== id) continue;

            transaction.owner = owner;

            if (kind === 'personal' && (transaction.category === 'csr' || transaction.category === 'holding')) {
                transaction.category = 'personal';
            } else if (kind === 'perusahaan' && transaction.category === 'personal') {
                transaction.category = 'csr';
            }
        }

        return { ok: true };
    });
}
