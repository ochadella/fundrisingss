'use client';

import { useRef, useState, type FormEvent } from 'react';

import type {
    Category,
    Profile,
    Role,
    Transaction
} from '../../lib/types';

import { api, money } from '../../lib/format';
import Modal from '../shared/Modal';

type Props = {
    role: Role;
    profile?: Profile;
    transactions?: Transaction[];
    onClose: () => void;
    onSaved: () => void | Promise<void>;
};

export default function ProspectForm({
    role,
    profile,
    transactions = [],
    onClose,
    onSaved
}: Props) {
    const personal = role === 'riani';
    const editing = Boolean(profile);

    const [name, setName] = useState(profile?.name || '');
    const [phone, setPhone] = useState(profile?.phone || '');
    const [address, setAddress] = useState(profile?.address || '');
    const [interest, setInterest] = useState(profile?.interest || '');
    const [note, setNote] = useState(profile?.note || '');

    const [category, setCategory] = useState<Category>(
        personal
            ? 'personal'
            : profile?.categoryHint === 'holding' ||
            (
                profile?.categoryHint !== 'csr' &&
                profile?.categories.includes('holding')
            )
                ? 'holding'
                : 'csr'
    );

    const statuses = personal
        ? ['Belum dinilai', 'Baru', 'Aktif', 'Loyal', 'Tidak aktif', 'Prospek']
        : ['Belum dinilai', 'Aktif', 'Tidak aktif', 'Prospek', 'Negosiasi'];

    const [relationship, setRelationship] = useState(
        profile?.relationship || 'Prospek'
    );

    const [kind, setKind] = useState<'personal' | 'perusahaan'>(personal ? 'personal' : 'perusahaan');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const pending = useRef(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (pending.current) return;

        pending.current = true;

        setBusy(true);
        setError('');

        try {
            await api(
                editing
                    ? 'profiles/' + encodeURIComponent(profile!.id)
                    : 'profiles',
                editing ? 'PATCH' : 'POST',
                {
                    name,
                    phone,
                    address,
                    interest,
                    note,
                    category,
                    relationship
                }
            );

            if (editing && kind !== (personal ? 'personal' : 'perusahaan')) {
                await api('profiles/' + encodeURIComponent(profile!.id) + '/move', 'POST', { kind });
            }
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);

            pending.current = false;

            return;
        }

        onClose();
        void onSaved();
    }

    return (
        <Modal
            title={
                editing
                    ? 'Edit profil ' + (personal ? 'donatur' : 'mitra')
                    : 'Tambah prospek ' + (personal ? 'donatur' : 'mitra')
            }
            description={
                editing
                    ? (profile?.sourceId || 'ID belum tersedia') +
                    ' · ' + money(profile?.totalMinor ?? 0)
                    : 'Profil baru belum menambah nominal fundraising sampai ada transaksi.'
            }
            wide={editing}
            busy={busy}
            onClose={onClose}
        >
            <form onSubmit={submit}>
                <label>
                    Nama

                    <input
                        required
                        value={name}
                        onChange={e => setName(e.target.value)}
                    />
                </label>

                <div className="form-grid">
                    {editing && (
                        <label>
                            Jenis donatur

                            <select value={kind} onChange={e => setKind(e.target.value as 'personal' | 'perusahaan')}>
                                <option value="personal">Personal</option>
                                <option value="perusahaan">Perusahaan</option>
                            </select>
                        </label>
                    )}

                    {!personal && (
                        <label>
                            Klasifikasi minat

                            <select
                                value={category}
                                onChange={e =>
                                    setCategory(e.target.value as Category)
                                }
                            >
                                <option value="csr">CSR &amp; Grants</option>
                                <option value="holding">Holding</option>
                            </select>
                        </label>
                    )}

                    <label>
                        Status hubungan

                        <select
                            value={relationship}
                            onChange={e => setRelationship(e.target.value)}
                        >
                            {statuses.map(status => (
                                <option key={status}>
                                    {status}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        WhatsApp / kontak

                        <input
                            value={phone}
                            onChange={e => setPhone(e.target.value)}
                        />
                    </label>

                    <label>
                        Alamat

                        <input
                            value={address}
                            onChange={e => setAddress(e.target.value)}
                        />
                    </label>

                    <label>
                        Minat / program

                        <input
                            value={interest}
                            onChange={e => setInterest(e.target.value)}
                        />
                    </label>
                </div>

                <label>
                    {personal
                        ? 'Catatan treatment / follow-up'
                        : 'Catatan kemitraan / pitching'}

                    <textarea
                        rows={3}
                        value={note}
                        onChange={e => setNote(e.target.value)}
                    />
                </label>

                {error && (
                    <p className="error" role="alert">
                        {error}
                    </p>
                )}

                <div className="modal-actions">
                    <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={onClose}
                    >
                        Batal
                    </button>

                    <button
                        type="submit"
                        className="primary"
                        disabled={busy}
                    >
                        {busy
                            ? 'Menyimpan…'
                            : editing
                                ? 'Simpan perubahan'
                                : 'Simpan prospek'}
                    </button>
                </div>
            </form>

            {editing && (
                <div>
                    <h2>Riwayat jurnal</h2>

                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Tanggal</th>
                                    <th>Akad</th>
                                    <th>Nominal</th>
                                    <th>Status data</th>
                                </tr>
                            </thead>

                            <tbody>
                                {transactions
                                    .filter(t => t.profileId === profile?.id)
                                    .map(t => (
                                        <tr key={t.id}>
                                            <td>{t.date}</td>
                                            <td>{t.fund}</td>
                                            <td>{money(t.amountMinor)}</td>
                                            <td>
                                                {t.review === 'included'
                                                    ? 'Masuk rekap'
                                                    : 'Review'}
                                            </td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>

                        {!transactions.some(
                            t => t.profileId === profile?.id
                        ) && (
                            <p className="empty">
                                Belum ada transaksi.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </Modal>
    );
}