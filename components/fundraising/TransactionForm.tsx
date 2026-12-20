'use client';

import {
    useRef,
    useState,
    type FormEvent
} from 'react';

import type {
    Category,
    Role,
    Transaction,
    Workspace
} from '../../lib/types';

import { api } from '../../lib/format';
import { HOLDING_CODES } from '../../lib/holding.mjs';
import Modal from '../shared/Modal';

type Props = {
    role: Role;
    data: Workspace;
    transaction?: Transaction;
    onClose: () => void;
    onSaved: () => void | Promise<void>;
};

function defaultDate() {
    const today = new Date(Date.now() + 7 * 3600000)
        .toISOString()
        .slice(0, 10);

    return today < '2026-01-01'
        ? '2026-01-01'
        : today > '2026-12-31'
            ? '2026-12-31'
            : today;
}

export default function TransactionForm({
    role,
    data,
    transaction,
    onClose,
    onSaved
}: Props) {
    const editing = Boolean(transaction);

    const [profileId, setProfileId] = useState(
        transaction?.profileId || ''
    );

    const [name, setName] = useState('');

    const [date, setDate] = useState(
        transaction?.date || defaultDate()
    );

    const [category, setCategory] = useState<Category>(
        transaction?.category ||
        (role === 'riani' ? 'personal' : 'csr')
    );

    const [holdingCode, setHoldingCode] = useState(
        HOLDING_CODES.includes(transaction?.rawCategory || '')
            ? transaction!.rawCategory
            : ''
    );

    const [fund, setFund] = useState(
        transaction?.fund || 'NON AKAD'
    );

    const [amount, setAmount] = useState(
        transaction?.amountMinor != null
            ? String(transaction.amountMinor / 100)
            : ''
    );

    const [receipt, setReceipt] = useState(
        transaction?.receipt || ''
    );

    const [bank, setBank] = useState(
        transaction?.bank || ''
    );

    const [note, setNote] = useState(
        transaction?.note || ''
    );

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const pending = useRef(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (pending.current) return;

        pending.current = true;

        setBusy(true);
        setError('');

        const payload = {
            profileId,
            name,
            date,
            category,
            holdingCode: category === 'holding'
                ? holdingCode
                : '',
            fund,
            amount,
            receipt,
            bank,
            note
        };

        try {
            await api(
                editing
                    ? 'transactions/' +
                        encodeURIComponent(transaction!.id)
                    : 'transactions',
                editing ? 'PATCH' : 'POST',
                payload
            );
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
                    ? 'Edit transaksi fundraising'
                    : 'Tambah transaksi fundraising'
            }
            description="Transaksi akun sendiri. Rekap dashboard diperbarui setelah penyimpanan."
            onClose={onClose}
            busy={busy}
        >
            <form onSubmit={submit}>
                <label>
                    Profil {role === 'riani' ? 'donatur' : 'mitra'}

                    <select
                        required={editing}
                        value={profileId}
                        onChange={event =>
                            setProfileId(event.target.value)
                        }
                    >
                        <option value="">
                            {editing
                                ? 'Pilih profil'
                                : 'Buat profil baru'}
                        </option>

                        {data.profiles.map(profile => (
                            <option
                                value={profile.id}
                                key={profile.id}
                            >
                                {profile.name} ·{' '}
                                {profile.sourceId || 'tanpa ID'}
                            </option>
                        ))}
                    </select>
                </label>

                {!profileId && !editing && (
                    <label>
                        Nama {role === 'riani'
                            ? 'donatur'
                            : 'perusahaan'}

                        <input
                            required
                            value={name}
                            onChange={event =>
                                setName(event.target.value)
                            }
                        />
                    </label>
                )}

                <div className="form-grid">
                    <label>
                        Tanggal

                        <input
                            type="date"
                            min="2026-01-01"
                            max="2026-12-31"
                            required
                            value={date}
                            onChange={event =>
                                setDate(event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Klasifikasi

                        <select
                            value={category}
                            onChange={event =>
                                setCategory(
                                    event.target.value as Category
                                )
                            }
                        >
                            {role === 'riani' ? (
                                <option value="personal">
                                    Donasi personal
                                </option>
                            ) : (
                                <>
                                    <option value="csr">
                                        CSR &amp; Grants
                                    </option>

                                    <option value="holding">
                                        Holding
                                    </option>
                                </>
                            )}
                        </select>
                    </label>

                    {category === 'holding' && (
                        <label>
                            Rincian holding

                            <select
                                required={!editing}
                                value={holdingCode}
                                onChange={event =>
                                    setHoldingCode(event.target.value)
                                }
                            >
                                <option value="">
                                    {editing
                                        ? 'Pertahankan rincian lama / belum dirinci'
                                        : 'Pilih holding'}
                                </option>

                                {HOLDING_CODES.map(code => (
                                    <option
                                        key={code}
                                        value={code}
                                    >
                                        {code}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}

                    <label>
                        Nominal (rupiah)

                        <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            max="1000000000000"
                            required
                            value={amount}
                            onChange={event =>
                                setAmount(event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Akad / peruntukan

                        <input
                            required
                            value={fund}
                            onChange={event =>
                                setFund(event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Kwitansi

                        <input
                            value={receipt}
                            onChange={event =>
                                setReceipt(event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Bank / kanal

                        <input
                            value={bank}
                            onChange={event =>
                                setBank(event.target.value)
                            }
                        />
                    </label>
                </div>

                <label>
                    Catatan

                    <textarea
                        rows={2}
                        value={note}
                        onChange={event =>
                            setNote(event.target.value)
                        }
                    />
                </label>

                <p className="muted">
                    {transaction?.review === 'review'
                        ? 'Baris ini tetap berstatus review Finance setelah diedit.'
                        : 'Catatan operasional ini belum berarti telah diverifikasi Finance.'}
                </p>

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
                                : 'Simpan transaksi'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}