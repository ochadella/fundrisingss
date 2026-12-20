import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { readState, mutate } from '../data/store.mjs';
import { hashPassword } from './session.mjs';
import { sendMail, devMail } from './mailer.mjs';
import { HttpError } from '../services/fundraising.mjs';

const TTL = 10 * 60 * 1000;
const COOLDOWN = 60 * 1000;
const MAX_TRIES = 5;
const MAX_PER_HOUR = 5;
const WEAK = ['12345678', '123456789', '1234567890', 'password', 'qwertyui'];

const same = (a, b) => {
    const x = Buffer.from(a), y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
};
const keyOf = (user, purpose) => `${user.id}:${purpose}`;
const findUser = (state, ident) => {
    const k = String(ident || '').trim().toLowerCase();
    if (!k) return null;
    return (state.users || []).find(u => u.active !== false && (u.username === k || String(u.email || '').trim().toLowerCase() === k)) || null;
};

export const maskEmail = email => {
    const [n = '', d = ''] = String(email).split('@');
    return `${n.slice(0, 1)}***@${d}`;
};

export function passwordProblem(next, current = '') {
    if (next.length < 8 || next.length > 128) return 'Password baru minimal 8 karakter.';
    if (current && next === current) return 'Password baru harus berbeda dari yang lama.';
    if (WEAK.includes(next.toLowerCase())) return 'Password terlalu mudah ditebak.';
    return '';
}

// Dipanggil DI DALAM mutate. Mengembalikan teks error (tanpa throw) agar jumlah percobaan salah tetap tersimpan.
export function verifyOtp(state, user, purpose, code, keep = false) {
    const key = keyOf(user, purpose);
    const otp = state.otps?.[key];

    if (!otp || otp.expiresAt < Date.now()) return 'Kode salah atau sudah kedaluwarsa. Minta kode baru.';

    if (!same(hashPassword(String(code || '').trim(), otp.salt), otp.hash)) {
        otp.attempts += 1;

        if (otp.attempts >= MAX_TRIES) {
            delete state.otps[key];
            return 'Terlalu banyak salah. Minta kode baru.';
        }

        return `Kode salah. Sisa percobaan: ${MAX_TRIES - otp.attempts}.`;
    }

    if (!keep) delete state.otps[key];
    return '';
}

async function issue(user, purpose) {
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const key = keyOf(user, purpose);
    let blocked = '';

    await mutate(state => {
        blocked = '';
        state.otps ??= {};

        const now = Date.now();
        const cur = state.otps[key];

        if (cur && now - cur.sentAt < COOLDOWN) {
            blocked = `Tunggu ${Math.ceil((COOLDOWN - (now - cur.sentAt)) / 1000)} detik sebelum meminta kode lagi.`;
            return;
        }

        const sends = (cur?.sends || []).filter(t => now - t < 3600000);

        if (sends.length >= MAX_PER_HOUR) {
            blocked = 'Terlalu banyak permintaan kode. Coba lagi dalam 1 jam.';
            return;
        }

        const salt = randomBytes(8).toString('hex');
        state.otps[key] = { salt, hash: hashPassword(code, salt), expiresAt: now + TTL, attempts: 0, sentAt: now, sends: [...sends, now] };
    });

    if (blocked) throw new HttpError(429, blocked);

    const what = purpose === 'reset' ? 'mengatur ulang password' : 'mengganti password';
    const text = `Kode verifikasi kamu: ${code}\n\nKode untuk ${what} akun Seribu Senyum Workspace. Berlaku 10 menit.\nJangan bagikan kode ini ke siapa pun. Abaikan email ini jika kamu tidak memintanya.`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:28px;border:1px solid #e1e9f1;border-radius:16px;color:#1d2757"><p style="margin:0 0 6px;font-size:13px;color:#6a7e93">Seribu Senyum Workspace</p><p style="margin:0 0 18px;font-size:15px">Kode untuk ${what}:</p><p style="margin:0 0 18px;font-size:34px;font-weight:700;letter-spacing:8px;color:#2D3979">${code}</p><p style="margin:0;font-size:12.5px;line-height:1.6;color:#6a7e93">Berlaku 10 menit. Jangan bagikan kode ini ke siapa pun. Abaikan email ini jika kamu tidak memintanya.</p></div>`;

    try {
        await sendMail({ to: user.email, subject: `Kode verifikasi Seribu Senyum: ${code}`, text, html });
    } catch (err) {
        await mutate(state => { delete state.otps?.[key]; });
        throw err;
    }

    return { to: maskEmail(user.email), dev: devMail() };
}

// Lupa password: jawaban selalu sama agar tidak membocorkan akun mana yang ada.
export async function forgotPassword(input) {
    const state = await readState();
    const user = findUser(state, input?.identifier);

    const shown = String(input?.identifier || '').includes('@') ? maskEmail(String(input.identifier).trim()) : '';

    if (!user || !user.email) return { ok: true, dev: devMail(), to: shown };

    try {
        await issue(user, 'reset');
    } catch (err) {
        if (err instanceof HttpError && err.status === 429) return { ok: true, dev: devMail(), to: shown };
        throw err;
    }

    return { ok: true, dev: devMail(), to: shown };
}

// Langkah 2: cek kode dulu (belum ganti password). Kode baru dihabiskan saat password disimpan.
export async function verifyResetCode(input) {
    const result = await mutate(state => {
        const user = findUser(state, input?.identifier);

        if (!user) return { error: 'Kode salah atau sudah kedaluwarsa. Minta kode baru.' };

        const bad = verifyOtp(state, user, 'reset', input?.code, true);

        return bad ? { error: bad } : { ok: true };
    });

    if (result.error) throw new HttpError(400, result.error);

    return { ok: true };
}

export async function resetPassword(input) {
    const next = String(input?.next || '');
    const problem = passwordProblem(next);

    if (problem) throw new HttpError(400, problem);

    const result = await mutate(state => {
        const user = findUser(state, input?.identifier);

        if (!user) return { error: 'Kode salah atau sudah kedaluwarsa. Minta kode baru.' };

        const bad = verifyOtp(state, user, 'reset', input?.code);

        if (bad) return { error: bad };

        user.salt = randomBytes(16).toString('hex');
        user.hash = hashPassword(next, user.salt);
        user.mustChange = false;
        user.passwordChangedAt = new Date().toISOString();

        state.audit ??= [];
        state.audit.push({ role: user.scope, actor: user.username, actorName: user.name, action: 'reset_password_otp', id: user.id, at: new Date().toISOString() });

        return { ok: true };
    });

    if (result.error) throw new HttpError(400, result.error);

    return { ok: true };
}

// Langkah 2 ganti password: cek kode dulu (belum dihabiskan; baru habis saat password disimpan).
export async function verifyOwnOtp(session, input) {
    if (!session) throw new HttpError(401, 'Silakan login.');

    const result = await mutate(state => {
        const user = (state.users || []).find(u => u.username === session.user && u.active !== false);

        if (!user) return { error: 'Akun tidak ditemukan.' };

        const bad = verifyOtp(state, user, 'password', input?.code, true);

        return bad ? { error: bad } : { ok: true };
    });

    if (result.error) throw new HttpError(400, result.error);

    return { ok: true };
}

export async function sendOwnOtp(session) {
    if (!session) throw new HttpError(401, 'Silakan login.');

    const state = await readState();
    const user = (state.users || []).find(u => u.username === session.user && u.active !== false);

    if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');
    if (!user.email) throw new HttpError(400, 'Akunmu belum punya email. Isi email di Profil saya dulu.');

    return { ok: true, ...(await issue(user, 'password')) };
}
