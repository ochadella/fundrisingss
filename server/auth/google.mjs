import { randomBytes } from 'node:crypto';
import { readState } from '../data/store.mjs';
import { issueToken, cookie } from './session.mjs';

const secure = () => (process.env.VERCEL || process.env.SUPABASE_URL ? '; Secure' : '');
const stateCookie = (value, age = 600) =>
    `ss_oauth=${value}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${age}${secure()}`;
const redirectUri = url => process.env.GOOGLE_REDIRECT_URI || `${url.origin}/api/auth/google/callback`;

function redirect(location, cookies = []) {
    const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
    for (const c of cookies) headers.append('Set-Cookie', c);
    return new Response(null, { status: 302, headers });
}
const fail = code => redirect(`/?login_error=${code}`, [stateCookie('', 0)]);

export function googleStart(url) {
    const id = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!id || !process.env.GOOGLE_CLIENT_SECRET?.trim()) return fail('google_off');
    const state = randomBytes(24).toString('hex');
    const params = new URLSearchParams({
        client_id: id,
        redirect_uri: redirectUri(url),
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account'
    });
    return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, [stateCookie(state)]);
}

export async function googleCallback(request, url) {
    try {
        const id = process.env.GOOGLE_CLIENT_ID?.trim();
        const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
        if (!id || !secret) return fail('google_off');
        if (url.searchParams.get('error')) return fail('google_cancel');

        const saved = request.headers.get('cookie')?.split(';').map(x => x.trim()).find(x => x.startsWith('ss_oauth='))?.slice(9);
        const state = url.searchParams.get('state');
        const code = url.searchParams.get('code');
        if (!saved || !state || saved !== state || !code) return fail('google_state');

        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: id,
                client_secret: secret,
                redirect_uri: redirectUri(url),
                grant_type: 'authorization_code'
            })
        });
        if (!tokenRes.ok) return fail('google_fail');
        const { access_token } = await tokenRes.json();

        const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
            headers: { Authorization: `Bearer ${access_token}` }
        });
        if (!infoRes.ok) return fail('google_fail');
        const info = await infoRes.json();
        const email = String(info.email || '').trim().toLowerCase();
        if (!email || info.email_verified !== true) return fail('google_fail');

        const state2 = await readState();
        const user = (state2.users || []).find(u => u.active !== false && String(u.email || '').trim().toLowerCase() === email);
        if (!user) return fail('google_unregistered');

        const token = await issueToken(user);
        return redirect('/', [cookie(token), stateCookie('', 0)]);
    } catch {
        return fail('google_fail');
    }
}
