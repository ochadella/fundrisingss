'use client';

import { useState } from 'react';

import { api } from '../../lib/format';
import { money } from '../../lib/format';
import type { DashboardData, User } from '../../lib/types';

type Field = 'name' | 'email' | 'phone' | 'position';

type Props = {
    user: User;
    onSaved: () => void | Promise<void>;
    onPassword: () => void;
    dash?: DashboardData | null;
};

const FIELDS: { key: Field; label: string; placeholder: string }[] = [
    { key: 'name', label: 'Nama lengkap', placeholder: 'Nama lengkap' },
    { key: 'email', label: 'Email', placeholder: 'nama@gmail.com' },
    { key: 'phone', label: 'No. WhatsApp', placeholder: '0812 3456 7890' },
    { key: 'position', label: 'Jabatan', placeholder: 'mis. Fundraising Officer' }
];

const ACCESS: Record<string, string[]> = {
    riani: ['Donatur personal', 'Follow-up donatur', 'Jurnal transaksi', 'Review data sendiri'],
    galis: ['Donatur perusahaan', 'CSR, grants, holding', 'Jurnal transaksi', 'Review data sendiri'],
    admin: ['Semua data fundraising', 'Kelola akun & peran', 'Riwayat profil', 'Antrean review', 'Pemetaan akad']
};

const Ring = ({ pct }: { pct: number }) => (
    <svg className="pk-ring" viewBox="0 0 64 64" aria-label={pct + ' persen'}>
        <circle cx="32" cy="32" r="26" className="t" />
        <circle cx="32" cy="32" r="26" className="v" strokeDasharray={`${(163.36 * Math.min(100, pct)) / 100} 163.36`} transform="rotate(-90 32 32)" />
        <text x="32" y="36" textAnchor="middle">{pct}%</text>
    </svg>
);

export default function ProfilePage({ user, onSaved, onPassword, dash }: Props) {
    const [editing, setEditing] = useState<Field | null>(null);
    const [value, setValue] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState('');

    const current = (key: Field) => (user[key] as string | undefined) || '';

    const pctIncluded = dash && dash.rawCount ? Math.round((dash.includedCount / dash.rawCount) * 100) : 0;
    const pctActive = dash && dash.totalDonors ? Math.round((dash.activeDonors / dash.totalDonors) * 100) : 0;
    const pctReview = dash && dash.rawCount ? Math.round((dash.reviewCount / dash.rawCount) * 100) : 0;

    const start = (key: Field) => {
        setEditing(key);
        setValue(current(key));
        setError('');
        setDone('');
    };

    const save = async () => {
        if (!editing) return;

        setBusy(true);
        setError('');

        try {
            await api('profile', 'PATCH', { [editing]: value });
            await onSaved();
            setEditing(null);
            setDone('Tersimpan. Admin otomatis diberi tahu soal perubahan ini.');
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <header className="sp-hero">
                <div>
                    <span className="sp-eyebrow">Profil saya</span>
                    <h1>{user.name}<em className="sp-pill">{user.roleName}</em></h1>
                    <p>{user.position || 'Jabatan belum diisi'} · @{user.user}</p>
                </div>

                <div className="sp-hero-actions">
                    <button className="sp-btn dark" onClick={onPassword}>Ganti password</button>
                </div>
            </header>

            {done && <p className="success-message" role="status">{done}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}

            <div className="pk-row">
                <section className="pk pk-main">
                    <div className="pk-head">
                        <span>{user.role === 'admin' ? 'Total donasi workspace' : 'Donasi yang kamu kelola'}</span>
                        <Ring pct={pctIncluded} />
                    </div>

                    <strong>{dash ? money(dash.totalMinor) : '-'}</strong>
                    <p>{dash ? `${dash.transactionCount.toLocaleString('id-ID')} transaksi · ${pctIncluded}% sudah masuk rekap` : 'Memuat…'}</p>
                </section>

                <section className="pk">
                    <div className="pk-head">
                        <span>Donatur aktif</span>
                        <Ring pct={pctActive} />
                    </div>

                    <strong>{dash ? dash.activeDonors.toLocaleString('id-ID') : '-'}</strong>
                    <p>{dash ? `dari ${dash.totalDonors.toLocaleString('id-ID')} donatur` : 'Memuat…'}</p>
                </section>

                <section className="pk">
                    <div className="pk-head">
                        <span>Menunggu review</span>
                        <Ring pct={pctReview} />
                    </div>

                    <strong>{dash ? dash.reviewCount.toLocaleString('id-ID') : '-'}</strong>
                    <p>{dash ? `baris dari ${dash.rawCount.toLocaleString('id-ID')} perlu dicek` : 'Memuat…'}</p>
                </section>
            </div>

            <div className="sp-cols">
                <section className="sp-card" id="pf-contact">
                    <h3>Informasi kontak</h3>

                    {FIELDS.map(f => (
                        <div key={f.key} className="sp-row">
                            <span className="sp-label">{f.label}</span>

                            {editing === f.key ? (
                                <span className="sp-edit">
                                    <input
                                        autoFocus
                                        value={value}
                                        placeholder={f.placeholder}
                                        onChange={e => setValue(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(null); }}
                                    />
                                    <button className="sp-btn dark" disabled={busy} onClick={save}>{busy ? '…' : 'Simpan'}</button>
                                    <button className="sp-btn" onClick={() => setEditing(null)}>Batal</button>
                                </span>
                            ) : (
                                <>
                                    <b className={current(f.key) ? '' : 'sp-empty'}>{current(f.key) || 'Belum diisi'}</b>
                                    <button className="sp-btn small" onClick={() => start(f.key)}>Ubah</button>
                                </>
                            )}
                        </div>
                    ))}
                </section>

                <div className="sp-stack">
                    <section className="sp-card">
                        <h3>Akses saya</h3>
                        <div className="sp-tags">
                            {(ACCESS[user.role] || []).map(item => <span key={item}>{item}</span>)}
                        </div>
                    </section>

                    <section className="sp-card sp-secure">
                        <h3>Keamanan</h3>
                        <p>Password tidak bisa dilihat siapa pun, termasuk admin. Setelah diganti, password lama langsung tidak berlaku.</p>
                        <button className="sp-btn dark" onClick={onPassword}>Ganti password</button>
                    </section>
                </div>
            </div>
        </>
    );
}
