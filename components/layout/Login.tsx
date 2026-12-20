'use client';

import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';

import { api } from '../../lib/format';

const GOOGLE_ERRORS: Record<string, string> = {
    google_off: 'Login dengan Google belum diaktifkan. Hubungi admin.',
    google_cancel: 'Login Google dibatalkan.',
    google_state: 'Sesi login Google tidak valid. Coba lagi.',
    google_fail: 'Login Google gagal. Coba lagi.',
    google_unregistered: 'Email Google ini belum terdaftar di workspace. Minta admin menambahkan emailmu di Kelola akun.'
};

const FEATURES = [
    ['Donasi dan donatur satu tempat', 'Transaksi, profil, dan follow-up tercatat rapi di satu workspace.'],
    ['Dicek sebelum masuk rekap', 'Setiap baris melewati review supaya angkanya bisa dipercaya.'],
    ['Akses sesuai peran', 'Individual, Corporate, dan Admin hanya melihat data yang relevan.']
];

export function Otp({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    const refs = useRef<Array<HTMLInputElement | null>>([]);
    const cells = Array.from({ length: 6 }, (_, i) => value[i] || '');

    useEffect(() => { refs.current[0]?.focus(); }, []);

    const put = (i: number, raw: string) => {
        const d = raw.replace(/\D/g, '');

        if (!d) return;

        const next = value.slice(0, i) + d;
        const out = next.slice(0, 6);

        onChange(out);
        refs.current[Math.min(out.length, 5)]?.focus();
    };

    const key = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Backspace') {
            e.preventDefault();
            onChange(value.slice(0, cells[i] ? i : Math.max(0, i - 1)));
            refs.current[Math.max(0, cells[i] ? i : i - 1)]?.focus();
        }

        if (e.key === 'ArrowLeft') refs.current[Math.max(0, i - 1)]?.focus();
        if (e.key === 'ArrowRight') refs.current[Math.min(5, i + 1)]?.focus();
    };

    const paste = (e: ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault();

        const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);

        onChange(d);
        refs.current[Math.min(d.length, 5)]?.focus();
    };

    return (
        <div className="lg-otp" role="group" aria-label="Kode 6 digit">
            {cells.map((c, i) => (
                <input
                    key={i}
                    ref={el => { refs.current[i] = el; }}
                    inputMode="numeric"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    maxLength={1}
                    aria-label={`Digit ${i + 1}`}
                    value={c}
                    onChange={e => put(i, e.target.value)}
                    onKeyDown={e => key(i, e)}
                    onPaste={paste}
                    onFocus={e => e.target.select()}
                />
            ))}
        </div>
    );
}

export default function Login({
    onLogin
}: {
    onLogin: () => void;
}) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [mode, setMode] = useState<'login' | 'forgot' | 'verify' | 'reset'>('login');
    const [ident, setIdent] = useState('');
    const [code, setCode] = useState('');
    const [np, setNp] = useState('');
    const [np2, setNp2] = useState('');
    const [ok, setOk] = useState('');
    const [dev, setDev] = useState(false);
    const [sentTo, setSentTo] = useState('');
    const [wait, setWait] = useState(0);

    useEffect(() => {
        const code = new URLSearchParams(window.location.search).get('login_error');

        if (code) {
            setError(GOOGLE_ERRORS[code] || 'Login gagal. Coba lagi.');
            window.history.replaceState(null, '', window.location.pathname);
        }
    }, []);

    useEffect(() => {
        if (wait <= 0) return;

        const t = setTimeout(() => setWait(w => w - 1), 1000);

        return () => clearTimeout(t);
    }, [wait]);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        setBusy(true);
        setError('');

        try {
            await api('login', 'POST', {
                username,
                password
            });

            onLogin();
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    }

    function go(next: 'login' | 'forgot' | 'verify' | 'reset') {
        setMode(next);
        setError('');
        setOk('');
    }

    async function sendCode(event?: FormEvent) {
        event?.preventDefault();

        setBusy(true);
        setError('');

        try {
            const r = await api<{ dev?: boolean; to?: string }>('auth/forgot', 'POST', { identifier: ident });

            setDev(Boolean(r?.dev));
            setSentTo(r?.to || '');
            setCode('');
            setWait(60);
            setMode('verify');
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    }

    async function verifyNow(event: FormEvent) {
        event.preventDefault();
        setError('');

        if (code.length !== 6) {
            setError('Masukkan 6 digit kode.');
            return;
        }

        setBusy(true);

        try {
            await api('auth/verify', 'POST', { identifier: ident, code });
            setMode('reset');
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    }

    async function resetNow(event: FormEvent) {
        event.preventDefault();
        setError('');

        if (np !== np2) {
            setError('Konfirmasi password tidak sama.');
            return;
        }

        setBusy(true);

        try {
            await api('auth/reset', 'POST', { identifier: ident, code, next: np });

            setUsername(ident.includes('@') ? '' : ident);
            setPassword('');
            setCode('');
            setNp('');
            setNp2('');
            setMode('login');
            setOk('Password berhasil diubah. Silakan masuk dengan password baru.');
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="lg">
            <div className="lg-frame">
                <div className="lg-blob" aria-hidden="true" />

                <section className="lg-left">
                    <img
                        className="lg-logo"
                        src="https://res.cloudinary.com/kyfyfkw0/image/upload/v1797754611/Brand_Guidelines_-_SERIBU_SENYUM_2026.png"
                        alt="Seribu Senyum"
                        onError={e => {
                            if (!e.currentTarget.src.endsWith('.svg')) e.currentTarget.src = '/seribu-senyum-logo.svg';
                        }}
                    />

                    <div className="lg-main">
                    <h1>
                        Setiap kebaikan,<br />
                        tercatat dengan baik.
                    </h1>

                    <ul className="lg-feats">
                        {FEATURES.map(([title, text]) => (
                            <li key={title}>
                                <i aria-hidden="true" />

                                <div>
                                    <b>{title}</b>
                                    <span>{text}</span>
                                </div>
                            </li>
                        ))}
                    </ul>
                    </div>

                    <small className="lg-foot">Fundraising workspace</small>
                </section>

                <section className="lg-card">
                    {mode === 'login' && (
                        <>
                            <h2>Masuk ke workspace</h2>
                            <p className="lg-sub">Gunakan akun fundraising masing-masing.</p>

                            <form onSubmit={submit}>
                                <input
                                    required
                                    aria-label="Username atau email"
                                    autoComplete="username"
                                    placeholder="Username atau email"
                                    value={username}
                                    onChange={e => setUsername(e.target.value)}
                                />

                                <div className="lg-pass">
                                    <input
                                        required
                                        aria-label="Password"
                                        type={show ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        placeholder="Password"
                                        value={password}
                                        onChange={e => setPassword(e.target.value)}
                                    />

                                    <button type="button" onClick={() => setShow(v => !v)}>
                                        {show ? 'Sembunyi' : 'Lihat'}
                                    </button>
                                </div>

                                <div className="lg-row">
                                    <button type="button" className="lg-link" onClick={() => { setIdent(username); go('forgot'); }}>
                                        Lupa password?
                                    </button>
                                </div>

                                {ok && <p className="lg-ok" role="status">{ok}</p>}

                                {error && (
                                    <p className="lg-error" role="alert">
                                        {error}
                                    </p>
                                )}

                                <button className="lg-submit" disabled={busy} type="submit">
                                    {busy ? 'Masuk…' : 'Masuk'}
                                </button>
                            </form>

                            <div className="lg-or"><span>atau masuk dengan</span></div>

                            <a className="lg-google" href="/api/auth/google/start">
                                <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
                                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                                </svg>

                                Google
                            </a>

                            <small className="lg-note">
                                Login Google hanya untuk email yang sudah didaftarkan admin.
                            </small>
                        </>
                    )}

                    {mode === 'forgot' && (
                        <>
                            <h2>Lupa password</h2>
                            <p className="lg-sub">Masukkan username atau email akunmu. Kami kirim kode 6 digit ke email yang terdaftar.</p>

                            <form onSubmit={sendCode}>
                                <input
                                    required
                                    aria-label="Username atau email"
                                    autoComplete="username"
                                    placeholder="Username atau email"
                                    value={ident}
                                    onChange={e => setIdent(e.target.value)}
                                />

                                {error && <p className="lg-error" role="alert">{error}</p>}

                                <button className="lg-submit" disabled={busy} type="submit">
                                    {busy ? 'Mengirim…' : 'Kirim kode'}
                                </button>
                            </form>

                            <div className="lg-row center">
                                <button type="button" className="lg-link" onClick={() => go('login')}>Kembali ke login</button>
                            </div>

                            <small className="lg-note">Akun tanpa email tidak bisa memakai fitur ini. Hubungi admin untuk menambahkan emailmu.</small>
                        </>
                    )}

                    {mode === 'verify' && (
                        <>
                            <h2>Masukkan kode</h2>
                            <p className="lg-sub">
                                Kode 6 digit dikirim ke<br />
                                <b>{sentTo || 'email yang terdaftar di akunmu'}</b>
                            </p>

                            <form onSubmit={verifyNow}>
                                {dev && (
                                    <p className="lg-hint">Mode lokal: email Gmail belum diatur, jadi kode dicetak di terminal server.</p>
                                )}

                                <Otp value={code} onChange={setCode} />

                                {error && <p className="lg-error" role="alert">{error}</p>}

                                <button className="lg-submit" disabled={busy || code.length !== 6} type="submit">
                                    {busy ? 'Memeriksa…' : 'Verifikasi kode'}
                                </button>
                            </form>

                            <p className="lg-wait">
                                {wait > 0 ? (
                                    <>Kirim ulang kode dalam <b>{`00:${String(wait).padStart(2, '0')}`}</b></>
                                ) : (
                                    <button type="button" className="lg-link" disabled={busy} onClick={() => sendCode()}>Kirim ulang kode</button>
                                )}
                            </p>

                            <div className="lg-row center">
                                <button type="button" className="lg-link" onClick={() => go('login')}>Kembali ke login</button>
                            </div>
                        </>
                    )}

                    {mode === 'reset' && (
                        <>
                            <h2>Buat password baru</h2>
                            <p className="lg-sub">Kode benar. Sekarang buat password barumu.</p>

                            <form onSubmit={resetNow}>
                                <input
                                    required
                                    autoFocus
                                    aria-label="Password baru"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    placeholder="Password baru (min. 8 karakter)"
                                    value={np}
                                    onChange={e => setNp(e.target.value)}
                                />

                                <input
                                    required
                                    aria-label="Ulangi password baru"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    placeholder="Ulangi password baru"
                                    value={np2}
                                    onChange={e => setNp2(e.target.value)}
                                />

                                {error && <p className="lg-error" role="alert">{error}</p>}

                                <button className="lg-submit" disabled={busy} type="submit">
                                    {busy ? 'Menyimpan…' : 'Simpan password'}
                                </button>
                            </form>

                            <div className="lg-row center">
                                <button type="button" className="lg-link" onClick={() => go('login')}>Batal</button>
                            </div>
                        </>
                    )}
                </section>
            </div>
        </main>
    );
}
