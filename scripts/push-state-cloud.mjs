// Pakai: SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di environment.
import { readFile } from 'node:fs/promises';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY');

const payload = JSON.parse(await readFile('private/state.json', 'utf8'));
const base = SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/fundraising_state';
const headers = { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };

const res = await fetch(base + '?on_conflict=id', {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: 1, version: 0, payload }),
});
if (!res.ok) throw new Error(`Gagal (${res.status}): ${(await res.text()).slice(0, 200)}`);

const check = await (await fetch(base + '?id=eq.1&select=payload', { headers })).json();
const p = check[0]?.payload || {};
console.log('Berhasil dikirim dari private/state.json');
console.log('akun staf:', (p.users || []).length, '| donatur:', (p.profiles || []).length, '| transaksi:', (p.transactions || []).length);
