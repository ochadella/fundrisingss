'use client';

import { useEffect, useState } from 'react';

import { api } from '../../lib/format';
import Popup from '../shared/Popup';
import { Otp } from './Login';

type Props = {
    forced?: boolean;
    onClose?: () => void;
    onDone: () => void;
    onLogout?: () => void;
};

export default function ChangePassword({ forced, onClose, onDone, onLogout }: Props) {
    const [step, setStep] = useState<'send' | 'code' | 'form'>(forced ? 'form' : 'send');
    const [sentTo, setSentTo] = useState('');
    const [dev, setDev] = useState(false);
    const [code, setCode] = useState('');
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [again, setAgain] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [wait, setWait] = useState(0);

    useEffect(() => {
        if (wait <= 0) return;

        const t = setTimeout(() => setWait(w => w - 1), 1000);

        return () => clearTimeout(t);
    }, [wait]);

    const sendCode = async () => {
        setError('');
        setBusy(true);

        try {
            const r = await api<{ to: string; dev?: boolean }>('password-otp', 'POST');

            setSentTo(r.to);
            setDev(Boolean(r.dev));
            setCode('');
            setWait(45);
            setStep('code');
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const checkCode = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setBusy(true);

        try {
            await api('password-otp/verify', 'POST', { code });
            setStep('form');
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (next !== again) {
            setError('Konfirmasi password tidak sama.');
            return;
        }

        setBusy(true);

        try {
            await api('change-password', 'POST', { current, next, ...(forced ? {} : { code }) });
            onDone();
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Popup
            title={forced ? 'Buat password baru' : 'Ganti password'}
            subtitle={forced
                ? 'Password dari admin hanya sementara. Buat password sendiri sebelum mulai bekerja.'
                : 'Demi keamanan, perubahan password perlu kode verifikasi dari email akunmu.'}
            onClose={forced ? undefined : onClose}
        >
            {step === 'send' ? (
                <div className="pw-form">
                    <p className="pw-note">Kami akan mengirim kode 6 digit ke email yang terdaftar di akunmu. Kode berlaku 10 menit.</p>

                    {error && <p className="error" role="alert">{error}</p>}

                    <div className="modal-actions">
                        <button type="button" className="d5-btn ghost" onClick={onClose}>Batal</button>

                        <button type="button" className="d5-btn neon" disabled={busy} onClick={sendCode}>
                            {busy ? 'Mengirim…' : 'Kirim kode ke email'}
                        </button>
                    </div>
                </div>
            ) : step === 'code' ? (
                <form className="pw-form" onSubmit={checkCode}>
                    <p className="pw-note pw-center">
                        Kode 6 digit dikirim ke<br />
                        <b>{sentTo}</b>
                        {dev && <><br />Mode lokal: kode dicetak di terminal server.</>}
                    </p>

                    <Otp value={code} onChange={setCode} />

                    {error && <p className="error" role="alert">{error}</p>}

                    <p className="pw-center pw-wait">
                        {wait > 0 ? (
                            <>Kirim ulang kode dalam <b>{`00:${String(wait).padStart(2, '0')}`}</b></>
                        ) : (
                            <button type="button" className="lg-link" disabled={busy} onClick={sendCode}>Kirim ulang kode</button>
                        )}
                    </p>

                    <div className="modal-actions">
                        <button type="button" className="d5-btn ghost" onClick={onClose}>Batal</button>

                        <button className="d5-btn neon" disabled={busy || code.length !== 6} type="submit">
                            {busy ? 'Memeriksa…' : 'Verifikasi kode'}
                        </button>
                    </div>
                </form>
            ) : (
                <form className="pw-form" onSubmit={submit}>
                    <label>{forced ? 'Password dari admin' : 'Password saat ini'}
                        <input type="password" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" required />
                    </label>

                    <label>Password baru <small>(minimal 8 karakter)</small>
                        <input type="password" value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" required minLength={8} />
                    </label>

                    <label>Ulangi password baru
                        <input type="password" value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" required minLength={8} />
                    </label>

                    {error && <p className="error" role="alert">{error}</p>}

                    <div className="modal-actions">
                        {forced && onLogout && (
                            <button type="button" className="d5-btn ghost" onClick={onLogout}>Keluar</button>
                        )}

                        <button className="d5-btn neon" disabled={busy} type="submit">
                            {busy ? 'Menyimpan…' : 'Simpan password'}
                        </button>
                    </div>
                </form>
            )}
        </Popup>
    );
}
