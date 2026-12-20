import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
const cloud = () => Boolean(process.env.VERCEL || process.env.SUPABASE_URL);
const folder = () => process.env.SS_DATA_DIR || join(process.cwd(), 'private');
let queue = Promise.resolve();
const file = () => join(folder(), 'state.json');
const loadLocal = async () => {
    try {
        return JSON.parse(await readFile(file(), 'utf8'));
    }
    catch (e) {
        if (e.code !== 'ENOENT')
            throw e;
        return JSON.parse(await readFile(join(folder(), 'seed.json'), 'utf8'));
    }
};
function cloudConfig() { const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY; if (!url || !key)
    throw new Error('Database cloud belum dikonfigurasi.'); return { url: url.replace(/\/$/, ''), headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } }; }
let cache = null; // { version, payload }: salinan terakhir dari Supabase
async function cloudRead() {
    const { url, headers } = cloudConfig();
    // Tanya versinya saja dulu (kecil). Kalau sama dengan salinan, tidak perlu unduh ulang.
    if (cache) {
        const head = await fetch(`${url}/rest/v1/fundraising_state?id=eq.1&select=version`, { headers, cache: 'no-store' });
        if (head.ok) {
            const [row] = await head.json();
            if (row && row.version === cache.version)
                return { ...structuredClone(cache.payload), version: cache.version };
        }
    }
    const res = await fetch(`${url}/rest/v1/fundraising_state?id=eq.1&select=version,payload`, { headers, cache: 'no-store' });
    if (!res.ok)
        throw new Error('Database cloud tidak dapat dibaca.');
    const [row] = await res.json();
    if (!row)
        throw new Error('Seed cloud belum diimpor.');
    cache = { version: row.version, payload: row.payload };
    return { ...structuredClone(row.payload), version: row.version };
}
export async function readState() { return cloud() ? cloudRead() : loadLocal(); }
export async function mutate(fn) {
    if (cloud()) {
        const { url, headers } = cloudConfig();
        for (let retry = 0; retry < 4; retry++) {
            const state = await cloudRead();
            const old = state.version;
            const result = fn(state);
            state.version = old + 1;
            const res = await fetch(`${url}/rest/v1/fundraising_state?id=eq.1&version=eq.${old}`, { method: 'PATCH', headers: { ...headers, Prefer: 'return=representation' }, body: JSON.stringify({ version: state.version, payload: state }) });
            if (!res.ok)
                throw new Error('Gagal menyimpan data cloud.');
            if ((await res.json()).length) {
                cache = { version: state.version, payload: structuredClone(state) };
                return result;
            }
        }
        throw new Error('Data berubah bersamaan. Silakan coba ulang.');
    }
    const job = queue.then(async () => { const state = await loadLocal(); const result = fn(state); state.version++; await mkdir(folder(), { recursive: true }); await writeFile(file() + '.tmp', JSON.stringify(state), { mode: 0o600 }); await rename(file() + '.tmp', file()); return result; });
    queue = job.catch(() => { });
    return job;
}

