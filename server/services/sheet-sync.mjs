// Sinkron Google Sheets -> web (satu arah, hanya membaca sheet).
// - Baris baru di sheet masuk ke web (bersih = langsung masuk rekap, bermasalah = antrean review, sama seperti impor awal).
// - Baris lama yang diedit di sheet menimpa nilainya di web (kunci pencocokan: No. kwitansi).
// - Baris yang hilang dari sheet ikut dihapus di web (soft delete: deletedAt + deletedBy 'sheets', tercatat di audit, bisa dipulihkan).
// - Transaksi yang dibuat di web (sourceRow kosong) dan yang sudah dihapus tidak disentuh.
import { createSign } from 'node:crypto';
import { mutate, readState } from '../data/store.mjs';

const SHEET_JOURNAL = '1GxVA8XSFh8vR8B2z9XXtzl8B7wvTmLoDi0hAGcxesaY'; // 2026. REKAPITULASI FUNDRAISING
const SHEET_MASTER = '18mrssknJyEh-CzBaDAIUBBOsJ0zsFAt68SxDsNk6pqw'; // DATABASE DONATUR & FUNDRAISING
const MISSING = 'tidak_ada_di_sheet';

export const clean = v => String(v ?? '').normalize('NFKC').split(/\s+/).filter(Boolean).join(' ');
export const key = v => clean(v).toUpperCase();
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const cents = v => (isNum(v) ? Math.round(v * 100) : null);
const dateOf = v => (isNum(v) ? new Date(Date.UTC(1899, 11, 30) + Math.round(v * 86400000)).toISOString().slice(0, 10) : '');

const CORP = /^(PT|CV|UD|PD|YAYASAN|YPI|SEKOLAH|BANK|KOPERASI|HIMPUNAN|OSIS|KARYAWAN|DINAS|MASJID|PONDOK|PESANTREN|KOMUNITAS|IKA (KIMIA|FARMASI|TEKNIK|UNAIR|UNESA)|SMA|SMP|SD|TK|MI|MTS|RS|RSU|KLINIK|APOTEK|TOKO)[. ]|^(HALOSIS)[. ]/;
const corporate = name => CORP.test(key(name) + ' ');

function category(v) {
    if (v === 'DONASI PERSONAL') return 'personal';
    if (v === 'CSR & GRANTS') return 'csr';
    if (['H.KAMILA', 'H.SAIM', 'H.PDC', 'H.PDC - PENGAJUAN', 'H.HOMPIMPA', 'H.AMI', 'H.ABS'].includes(v)) return 'holding';
    if (v === 'EVENT & TICKETING') return 'event';
    if (v === 'PITCHING') return 'pitching';
    return 'unassigned';
}

// ---- Google (tanpa paket tambahan) ----
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');

async function accessToken() {
    const raw = process.env.GOOGLE_SHEETS_KEY;

    if (!raw) throw new Error('GOOGLE_SHEETS_KEY belum diisi di environment.');

    const k = JSON.parse(raw);
    const now = Math.floor(Date.now() / 1000);
    const head = b64({ alg: 'RS256', typ: 'JWT' });
    const body = b64({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3300 });
    const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(k.private_key, 'base64url');
    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${sig}` })
    });

    if (!res.ok) throw new Error(`Token Google ditolak (${res.status}).`);

    return (await res.json()).access_token;
}

async function readTab(token, id, tab, cols) {
    const range = encodeURIComponent(`'${tab}'!${cols}`);
    const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&majorDimension=ROWS`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
    });

    if (!res.ok) throw new Error(`Tab ${tab}: gagal dibaca (${res.status}).`);

    const rows = new Map();

    ((await res.json()).values || []).forEach((r, i) => rows.set(i + 1, r));

    return rows;
}

async function googleRows() {
    const token = await accessToken();
    const [journal, noid, db] = await Promise.all([
        readTab(token, SHEET_JOURNAL, 'JURNAL', 'A:K'),
        readTab(token, SHEET_JOURNAL, 'NO.ID', 'A:D'),
        readTab(token, SHEET_MASTER, 'DATABASE', 'A:D')
    ]);

    return { journal, noid, db };
}

// ---- Olah baris sheet jadi transaksi (aturan sama dengan scripts/clean_2026.py) ----
export function compute({ journal, noid, db }) {
    const contacts = new Map();
    const addContacts = (rows, start, cols) => {
        for (const [n, a] of rows) {
            if (n < start) continue;

            const [id, name, phone, address] = cols.map(i => clean(a[i]));

            if (id && name) contacts.set(key(id), [...(contacts.get(key(id)) || []), { name, phone, address }]);
        }
    };

    addContacts(noid, 3, [0, 1, 2, 3]);
    addContacts(db, 4, [0, 1, 3, 2]);

    const rows = [...journal]
        .map(([n, a]) => [n, Array.from({ length: 11 }, (_, i) => a[i])])
        .filter(([n, a]) => n > 1 && a.some(v => clean(v)));
    const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    const receipts = new Map();
    const exact = new Map();
    const namesById = new Map();

    for (const [, a] of rows) {
        if (clean(a[2])) bump(receipts, key(a[2]));

        bump(exact, a.slice(0, 11).map(key).join('|'));

        if (key(a[1]) && key(a[3])) namesById.set(key(a[1]), new Set([...(namesById.get(key(a[1])) || []), key(a[3])]));
    }

    const tx = [];
    const profiles = new Map();

    for (const [n, a] of rows) {
        const [d, idRaw, receiptRaw, nameRaw, amt, note, mutation, status, fundRaw, bank, rawcatRaw] = a;
        const id = clean(idRaw);
        const name = clean(nameRaw);
        const receipt = clean(receiptRaw);
        const fund = clean(fundRaw);
        const rawcat = clean(rawcatRaw);
        let cat = category(key(rawcat));
        let owner = cat === 'personal' ? 'riani' : ['csr', 'holding'].includes(cat) ? 'galis' : 'unassigned';
        let moved = false;

        if (cat === 'personal' && corporate(name)) { cat = 'csr'; owner = 'galis'; moved = true; }
        if (owner === 'unassigned') owner = corporate(name) ? 'galis' : 'riani';

        const c = cents(amt);
        const day = dateOf(d);
        const flags = [];
        const blocking = [];
        const flag = (code, block = false) => { flags.push(code); if (block) blocking.push(code); };

        if (!day.startsWith('2026-')) flag('tanggal_tidak_valid', true);
        if (c == null || c <= 0) flag('nominal_tidak_valid', true);
        if (key(status) !== 'MASUK') flag('status_bukan_masuk', true);
        if (clean(mutation) || key(fund).includes('MUTASI')) flag('mutasi_perlu_rekonsiliasi', true);
        if (key(fund).includes('NON TUNAI')) flag('non_tunai', true);
        if (cat === 'unassigned') flag('klasifikasi_belum_diputuskan', true);
        if (moved) flag('perusahaan_ke_galis');
        if (!id) flag('id_kosong');
        if (!name) flag('nama_kosong');
        if (!receipt) flag('kwitansi_kosong');
        else if (receipts.get(key(receipt)) > 1) flag('kwitansi_berulang', true);
        if (exact.get(a.slice(0, 11).map(key).join('|')) > 1) flag('baris_identik', true);
        if (!fund) flag('akad_kosong');
        if (id && namesById.get(key(id))?.size > 1) flag('nama_berbeda_satu_id');

        const pid = id && name ? `${owner}:${key(id)}:${key(name)}` : `${owner}:ROW:${n}`;

        if (!profiles.has(pid)) {
            const match = id && name ? (contacts.get(key(id)) || []).filter(x => key(x.name) === key(name)) : [];
            const phones = [...new Set(match.map(x => x.phone).filter(Boolean))];
            const addrs = [...new Set(match.map(x => x.address).filter(Boolean))];

            if (phones.length > 1 || addrs.length > 1) flag('kontak_berbeda');

            profiles.set(pid, { id: pid, sourceId: id, name: name || 'Nama belum diisi', owner, phone: phones.length === 1 ? phones[0] : '', address: addrs.length === 1 ? addrs[0] : '', note: '', interest: '', relationship: 'Belum dinilai' });
        }

        tx.push({
            id: `J2026-${n}`,
            profileId: pid,
            date: day,
            receipt,
            amountMinor: c,
            rawAmount: clean(amt),
            category: cat,
            rawCategory: rawcat,
            owner,
            fund,
            bank: clean(bank),
            note: clean(note),
            rawStatus: clean(status),
            rawMutation: clean(mutation),
            review: blocking.length ? 'review' : 'included',
            flags,
            blockingFlags: blocking,
            sourceRow: n
        });
    }

    return { tx, profiles };
}

const sheetFp = (t, profiles) => {
    const p = profiles.get(t.profileId) || {};

    return [t.date, key(p.sourceId), t.amountMinor, key(p.name === 'Nama belum diisi' ? '' : p.name), key(t.receipt)].join('|');
};

// Menerapkan hasil sheet ke `state` (mengubah state-nya) dan mengembalikan angka ringkasan.
export function applyTo(state, { tx: sheetTx, profiles: sheetProfiles }) {
    const byId = new Map((state.profiles || []).map(p => [p.id, p]));
    const web = (state.transactions || []).filter(t => t.sourceRow != null && !t.deletedAt);
    const usedIds = new Set((state.transactions || []).map(t => t.id));
    const webFp = t => t.src || sheetFp(t, byId);
    const pool = new Map();

    for (const w of web) {
        const k = webFp(w);

        pool.set(k, [...(pool.get(k) || []), w]);
    }

    const out = { sheet: sheetTx.length, web: web.length, same: 0, added: 0, changed: 0, deleted: 0, restored: 0, moved: 0 };
    const unmatched = [];

    for (const s of sheetTx) {
        const k = sheetFp(s, sheetProfiles);
        const list = pool.get(k);

        if (list?.length) {
            const w = list.shift();

            if (w.sourceRow !== s.sourceRow) out.moved++;

            w.sourceRow = s.sourceRow;
            w.src = k;
            out.same++;

            if (w.flags?.includes(MISSING)) {
                w.flags = w.flags.filter(f => f !== MISSING);
                w.blockingFlags = (w.blockingFlags || []).filter(f => f !== MISSING);
                if (!w.blockingFlags.length && w.review === 'review') w.review = 'included';
                out.restored++;
            }
        } else {
            unmatched.push([s, k]);
        }
    }

    const leftovers = [...pool.values()].flat();

    // Pengaman: kalau sheet tampak rusak atau salah tab, jangan ubah apa pun.
    if (web.length > 50 && (sheetTx.length < web.length * 0.5 || leftovers.length > Math.max(25, web.length * 0.2))) {
        throw new Error(`Sinkron dibatalkan: sheet ${sheetTx.length} baris vs web ${web.length}, ${leftovers.length} tidak cocok. Cek sheet-nya dulu.`);
    }

    const ensureProfile = pid => {
        if (!byId.has(pid)) {
            const p = { ...sheetProfiles.get(pid) };

            state.profiles.push(p);
            byId.set(pid, p);
        }

        return byId.get(pid);
    };

    const byReceipt = new Map();

    for (const w of leftovers) if (clean(w.receipt)) byReceipt.set(key(w.receipt), [...(byReceipt.get(key(w.receipt)) || []), w]);

    const sheetReceiptCount = new Map();

    for (const [s] of unmatched) if (s.receipt) sheetReceiptCount.set(key(s.receipt), (sheetReceiptCount.get(key(s.receipt)) || 0) + 1);

    const taken = new Set();

    for (const [s, k] of unmatched) {
        const cand = s.receipt ? byReceipt.get(key(s.receipt)) : null;

        if (cand?.length === 1 && sheetReceiptCount.get(key(s.receipt)) === 1 && !taken.has(cand[0])) {
            const w = cand[0];
            const sp = sheetProfiles.get(s.profileId);

            taken.add(w);

            // Donatur berpindah (ID atau nama diedit): arahkan ke profil yang sesuai, jangan ubah jenis (owner/kategori).
            if (sp && (key(sp.sourceId) !== key(byId.get(w.profileId)?.sourceId) || key(sp.name) !== key(byId.get(w.profileId)?.name))) {
                const pid = sp.sourceId && sp.name ? `${w.owner}:${key(sp.sourceId)}:${key(sp.name)}` : w.profileId;

                if (pid !== w.profileId) {
                    if (!byId.has(pid)) {
                        const p = { ...sp, id: pid, owner: w.owner };

                        state.profiles.push(p);
                        byId.set(pid, p);
                    }

                    w.profileId = pid;
                }
            }

            Object.assign(w, {
                date: s.date, receipt: s.receipt, amountMinor: s.amountMinor, rawAmount: s.rawAmount, rawStatus: s.rawStatus,
                rawMutation: s.rawMutation, rawCategory: s.rawCategory, fund: s.fund, bank: s.bank, note: s.note, sourceRow: s.sourceRow,
                flags: s.flags, blockingFlags: s.blockingFlags, review: s.blockingFlags.length ? 'review' : 'included', src: k
            });
            out.changed++;
        } else {
            let id = s.id;

            if (usedIds.has(id)) id = `${s.id}-${Date.now().toString(36)}`;

            usedIds.add(id);
            ensureProfile(s.profileId);
            state.transactions.push({ ...s, id, src: k });
            out.added++;
        }
    }

    // Ada di web tapi sudah tidak di sheet: ikut dihapus (soft delete, bisa dipulihkan dan tercatat di audit).
    const now = new Date().toISOString();

    for (const w of leftovers) {
        if (taken.has(w)) continue;

        w.deletedAt = now;
        w.deletedBy = 'sheets';
        out.deleted++;
    }

    return out;
}

export async function runSheetSync({ apply = true, rows } = {}) {
    const computed = compute(rows || await googleRows());

    // Cek dulu di salinan: kalau tidak ada yang berubah, jangan menulis ke database (hemat, dan aman dipanggil sering).
    const probe = applyTo(structuredClone(await readState()), computed);

    if (!apply) return { dryRun: true, ...probe };

    if (!(probe.added || probe.changed || probe.deleted || probe.restored || probe.moved)) return { dryRun: false, ...probe };

    let counts;

    await mutate(state => {
        counts = applyTo(state, computed);
        state.sheetSync = { at: new Date().toISOString(), ...counts };

        if (counts.added || counts.changed || counts.deleted || counts.restored) {
            state.audit ??= [];
            state.audit.push({
                role: 'admin',
                actor: 'sheets',
                actorName: 'Sinkron Google Sheets',
                action: 'sync_sheets',
                id: 'sps-2026',
                at: state.sheetSync.at,
                label: `${counts.added} baru, ${counts.changed} berubah, ${counts.deleted} dihapus`
            });
        }

        return counts;
    });

    return { dryRun: false, ...counts };
}

// Dipanggil dari halaman web yang sedang terbuka (tiap ~20 detik), supaya perubahan di sheet cepat tampil.
// Dibatasi: satu proses sekali jalan, jeda minimal antar proses, error tidak dilempar ke pengguna.
let running = null;
let lastRun = 0;

export async function autoSheetSync(minGapMs = 15000) {
    if (running) return running;

    if (Date.now() - lastRun < minGapMs) return { skipped: true };

    lastRun = Date.now();

    running = runSheetSync({ apply: true })
        .then(r => ({ ran: true, added: r.added, changed: r.changed, deleted: r.deleted }))
        .catch(err => {
            console.error('[SINKRON OTOMATIS GAGAL]', String(err?.message || err).slice(0, 300));

            return { error: true };
        })
        .finally(() => { running = null; });

    return running;
}
