'use client';

import { useState } from 'react';

import { api } from '../../lib/format';
import Popup from '../shared/Popup';
import type { User } from '../../lib/types';

type Props = {
    user: User;
    onClose: () => void;
    onSaved: () => void;
};

export default function ProfileEditor({ user, onClose, onSaved }: Props) {
    const [form, setForm] = useState({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        position: user.position || ''
    });
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setBusy(true);

        try {
            await api('profile', 'PATCH', form);
            onSaved();
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

    return (
        <Popup
            title="Profil saya"
            subtitle="Perubahan profil otomatis diberitahukan ke admin. Password tidak terlihat oleh siapa pun."
            onClose={onClose}
        >
            <form className="pw-form" onSubmit={submit}>
                <label>Nama lengkap
                    <input value={form.name} onChange={set('name')} required minLength={2} maxLength={60} />
                </label>

                <label>Email
                    <input type="email" value={form.email} onChange={set('email')} placeholder="mis. nama@gmail.com" autoComplete="off" />
                </label>

                <label>No. WhatsApp
                    <input value={form.phone} onChange={set('phone')} placeholder="mis. 0812 3456 7890" inputMode="tel" autoComplete="off" />
                </label>

                <label>Jabatan
                    <input value={form.position} onChange={set('position')} placeholder="mis. Fundraising Officer" maxLength={60} />
                </label>

                <p className="hint">Username <b>{user.user}</b> dan peran <b>{user.roleName}</b> hanya bisa diubah admin.</p>

                {error && <p className="error" role="alert">{error}</p>}

                <div className="modal-actions">
                    <button type="button" className="d5-btn ghost" onClick={onClose}>Batal</button>
                    <button className="d5-btn neon" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
                </div>
            </form>
        </Popup>
    );
}
