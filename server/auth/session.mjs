import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
const cloud = () => Boolean(process.env.VERCEL || process.env.SUPABASE_URL);
const localSecret = randomBytes(32).toString('hex');
const secret = () => {
    const value = process.env.SESSION_SECRET;
    if (cloud() && (!value || value.length < 32))
        throw new Error('SESSION_SECRET wajib diatur.');
    return value || localSecret;
};
import { readState, mutate } from '../data/store.mjs';
export const ROLES = { riani: 'Riani', galis: 'Galis', admin: 'Admin' };
export const hashPassword = (password, salt) => scryptSync(password, salt, 32).toString('hex');
const sign = value => createHmac('sha256', secret()).update(value).digest('base64url');
const equal = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export async function login(username, password) {
    const name = String(username || '').trim().toLowerCase();
    if (!name || typeof password !== 'string' || password.length > 256)
        return null;
    const state = await readState();
    const user = (state.users || []).find(u => (u.username === name || (u.email && String(u.email).trim().toLowerCase() === name)) && u.active !== false);
    // Tetap hitung hash agar waktu respons tidak membocorkan username yang ada.
    const ok = equal(hashPassword(password, user?.salt || 'x'), user?.hash || hashPassword('x', 'x'));
    if (!user || !ok)
        return null;
    return issueToken(user);
}
export async function issueToken(user) {
    try {
        await mutate(s => { const u = (s.users || []).find(x => x.id === user.id); if (u) u.lastLoginAt = new Date().toISOString(); });
    }
    catch { /* catatan login terakhir tidak boleh menggagalkan login */ }
    const session = { role: user.scope, user: user.username, name: user.name };
    const payload = Buffer.from(JSON.stringify({ ...session, expires: Date.now() + 8 * 60 * 60 * 1000 })).toString('base64url');
    return `${payload}.${sign(payload)}`;
}
export function getSession(request) {
    const token = request.headers.get('cookie')?.split(';').map(x => x.trim()).find(x => x.startsWith('ss_session='))?.slice(11);
    if (!token)
        return null;
    try {
        const [payload, sig, ...rest] = token.split('.');
        if (rest.length || !payload || !sig || !equal(sign(payload), sig))
            return null;
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
        if (!Object.hasOwn(ROLES, data.role) || !(data.expires > Date.now()))
            return null;
        return { role: data.role, user: data.user || data.role, name: data.name || ROLES[data.role] };
    }
    catch {
        return null;
    }
}
export const getRole = request => getSession(request)?.role ?? null;
export function cookie(token, maxAge = 28800) { return `ss_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${cloud() ? '; Secure' : ''}`; }
