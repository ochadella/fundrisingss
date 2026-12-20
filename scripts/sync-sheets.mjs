// Sinkron Google Sheets -> web. TAHAP 1: HANYA MEMBACA dan membuat laporan (dry-run).
// Tidak mengubah sheet, tidak mengubah private/state.json, tidak menulis ke Supabase.
//
// Jalankan:  GOOGLE_SA_KEY_FILE=~/Documents/rahasia/sps-sync-key.json node scripts/sync-sheets.mjs
// Opsi:      --state private/state.json   (salinan data web yang dibandingkan)
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Sheet 1 = "2026. REKAPITULASI FUNDRAISING" (tab JURNAL, NO.ID); sheet 2 = "DATABASE DONATUR & FUNDRAISING" (tab DATABASE).
export const SHEETS = {
    journal: '1GxVA8XSFh8vR8B2z9XXtzl8B7wvTmLoDi0hAGcxesaY',
    master: '18mrssknJyEh-CzBaDAIUBBOsJ0zsFAt68SxDsNk6pqw'
};

export const clean = v => String(v ?? '').normalize('NFKC').split(/\s+/).filter(Boolean).join(' ');
export const key = v => clean(v).toUpperCase();
const isNum = v => typeof v === 'number' && Number.isFinite(v);
export const toCents = v => (isNum(v) ? Math.round(v * 100) : null);
export const toDate = v => (isNum(v) ? new Date(Date.UTC(1899, 11, 30) + Math.round(v * 86400000)).toISOString().slice(0, 10) : '');

// ---- Akses Google (tanpa paket tambahan) ----
async function loadKey() {
    if (process.env.GOOGLE_SHEETS_KEY) return JSON.parse(process.env.GOOGLE_SHEETS_KEY);

    const file = (process.env.GOOGLE_SA_KEY_FILE || join(homedir(), 'Documents/rahasia/sps-sync-key.json')).replace(/^~/, homedir());

    return JSON.parse(await readFile(file, 'utf8'));
}

const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');

export async function accessToken(scope = 'https://www.googleapis.com/auth/spreadsheets.readonly') {
    const k = await loadKey();
    const now = Math.floor(Date.now() / 1000);
    const head = b64({ alg: 'RS256', typ: 'JWT' });
    const body = b64({ iss: k.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3300 });
    const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(k.private_key, 'base64url');
    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${sig}` })
    });

    if (!res.ok) throw new Error(`Token Google ditolak (${res.status}).`);

    return (await res.json()).access_token;
}

// Hasil: peta nomor baris (mulai 1) -> larik sel. Angka dan tanggal diambil mentah (sama seperti pembacaan xlsx).
export async function readTab(token, sheetId, tab, cols = 'A:K') {
    const range = encodeURIComponent(`'${tab}'!${cols}`);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER&majorDimension=ROWS`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });

    if (!res.ok) {
        const why = res.status === 403 ? 'robot belum jadi Editor di sheet ini, atau Google Sheets API belum diaktifkan' : res.status === 404 ? 'sheet atau tab tidak ditemukan' : 'gagal membaca';

        throw new Error(`${tab}: ${why} (${res.status}).`);
    }

    const { values = [] } = await res.json();
    const rows = new Map();

    values.forEach((r, i) => rows.set(i + 1, r));

    return rows;
}

// ---- Baca baris sheet jadi bentuk yang sama dengan transaksi di web ----
export function parseJournal(rows) {
    const out = [];

    for (const [n, a] of rows) {
        if (n <= 1) continue;

        const [d, id, receipt, name, amt, note, mutation, status, fund, bank, rawcat] = a;

        if (!a.slice(0, 11).some(v => clean(v))) continue;

        out.push({
            row: n,
            date: toDate(d),
            donorId: clean(id),
            receipt: clean(receipt),
            name: clean(name),
            cents: toCents(amt),
            raw: { note: clean(note), mutation: clean(mutation), status: clean(status), fund: clean(fund), bank: clean(bank), rawcat: clean(rawcat) }
        });
    }

    return out;
}

export function parseDonors(rows, start, cols) {
    const out = [];

    for (const [n, a] of rows) {
        if (n < start) continue;

        const [id, name] = cols.map(i => clean(a[i]));

        if (id && name) out.push({ row: n, id, name });
    }

    return out;
}

// ---- Bandingkan sheet dengan data web ----
const fp = t => [t.date, key(t.donorId), t.cents, key(t.name), key(t.receipt)].join('|');

export function webTx(state) {
    const byId = new Map((state.profiles || []).map(p => [p.id, p]));

    return (state.transactions || []).map(t => {
        const p = byId.get(t.profileId) || {};

        return { web: t, date: t.date, donorId: clean(p.sourceId), receipt: clean(t.receipt), name: p.name === 'Nama belum diisi' ? '' : clean(p.name), cents: t.amountMinor, row: t.sourceRow };
    });
}

export function compare(sheetRows, state) {
    const web = webTx(state);
    const pool = new Map();

    for (const w of web) {
        const k = fp(w);

        if (!pool.has(k)) pool.set(k, []);

        pool.get(k).push(w);
    }

    let same = 0;
    const onlySheet = [];

    for (const s of sheetRows) {
        const list = pool.get(fp(s));

        if (list?.length) {
            list.pop();
            same++;
        } else {
            onlySheet.push(s);
        }
    }

    const onlyWeb = [...pool.values()].flat();

    // Kwitansi sama tapi isi beda = baris yang diedit.
    const byReceipt = new Map();

    for (const w of onlyWeb) if (w.receipt) byReceipt.set(key(w.receipt), [...(byReceipt.get(key(w.receipt)) || []), w]);

    const changed = [];
    const added = [];

    for (const s of onlySheet) {
        const cand = s.receipt ? byReceipt.get(key(s.receipt)) : null;

        if (cand?.length === 1) {
            const w = cand[0];
            const diff = [];

            if (s.date !== w.date) diff.push(`tanggal ${w.date} -> ${s.date}`);
            if (s.cents !== w.cents) diff.push(`nominal ${w.cents / 100} -> ${s.cents / 100}`);
            if (key(s.name) !== key(w.name)) diff.push(`nama ${w.name} -> ${s.name}`);
            if (key(s.donorId) !== key(w.donorId)) diff.push(`ID ${w.donorId} -> ${s.donorId}`);

            changed.push({ s, w, diff });
            onlyWeb.splice(onlyWeb.indexOf(w), 1);
            byReceipt.delete(key(s.receipt));
        } else {
            added.push(s);
        }
    }

    return { sheet: sheetRows.length, web: web.length, same, changed, added, missing: onlyWeb };
}

export function compareDonors(donors, state) {
    const have = new Set((state.profiles || []).map(p => `${key(p.sourceId)}|${key(p.name)}`));
    const ids = new Set((state.profiles || []).map(p => key(p.sourceId)));
    const seen = new Set();
    const fresh = [];

    for (const d of donors) {
        const k = `${key(d.id)}|${key(d.name)}`;

        if (seen.has(k)) continue;

        seen.add(k);

        if (!have.has(k)) fresh.push({ ...d, idKnown: ids.has(key(d.id)) });
    }

    return { total: seen.size, fresh };
}

const rp = c => (c == null ? '-' : 'Rp' + (c / 100).toLocaleString('id-ID'));
const show = (title, list, f, n = 8) => {
    if (!list.length) return;

    console.log(`\n${title} (${list.length}${list.length > n ? `, ${n} pertama` : ''}):`);
    list.slice(0, n).forEach(x => console.log('  - ' + f(x)));
};

export function printReport(r, d) {
    console.log('\n=== LAPORAN DRY-RUN (tidak ada yang diubah) ===');
    console.log(`Baris transaksi di sheet : ${r.sheet}`);
    console.log(`Transaksi di web         : ${r.web}`);
    console.log(`Sama persis              : ${r.same}`);
    console.log(`Baru di sheet            : ${r.added.length}`);
    console.log(`Berubah di sheet         : ${r.changed.length}`);
    console.log(`Ada di web, tidak di sheet: ${r.missing.length}`);
    show('Baru di sheet', r.added, s => `baris ${s.row}: ${s.date} ${s.donorId} ${s.name} ${rp(s.cents)} ${s.receipt}`);
    show('Berubah di sheet', r.changed, c => `baris ${c.s.row} ${c.s.receipt}: ${c.diff.join('; ')}`);
    show('Ada di web tapi tidak di sheet', r.missing, w => `baris lama ${w.row}: ${w.date} ${w.donorId} ${w.name} ${rp(w.cents)} ${w.receipt}`);

    if (d) {
        console.log(`\nDonatur unik di sheet     : ${d.total}`);
        console.log(`Donatur baru (belum di web): ${d.fresh.length}`);
        show('Donatur baru', d.fresh, x => `${x.id} ${x.name}${x.idKnown ? ' (ID sudah ada, nama beda)' : ''}`);
    }

    console.log('\nCatatan: laporan ini hanya membandingkan. Belum ada data yang dimasukkan ke web.\n');
}

async function main() {
    const sIdx = process.argv.indexOf('--state');
    const statePath = resolve(sIdx > 0 ? process.argv[sIdx + 1] : 'private/state.json');
    const state = JSON.parse(await readFile(statePath, 'utf8'));
    const token = await accessToken();

    const [jr, noid, db] = await Promise.all([
        readTab(token, SHEETS.journal, 'JURNAL'),
        readTab(token, SHEETS.journal, 'NO.ID', 'A:D'),
        readTab(token, SHEETS.master, 'DATABASE', 'A:D')
    ]);

    const donors = [...parseDonors(noid, 3, [0, 1]), ...parseDonors(db, 4, [0, 1])];

    printReport(compare(parseJournal(jr), state), compareDonors(donors, state));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch(e => { console.error('GAGAL:', e.message); process.exit(1); });
}
