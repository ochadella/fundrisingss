'use client';

import { useState } from 'react';

import type {
    Role,
    Transaction,
    Workspace
} from '../../lib/types';

import {
    api,
    downloadFile,
    labels,
    money
} from '../../lib/format';

import Pagination from '../shared/Pagination';
import { ActBtn, EditIcon, TrashIcon } from '../shared/ActionIcons';
import ConfirmDelete from '../shared/ConfirmDelete';
import TransactionForm from './TransactionForm';

type Props = {
    role: Role;
    data: Workspace;
    review: boolean;
    isAdmin?: boolean;
    onRefresh: () => void | Promise<void>;
};

export default function Journal({
    role,
    data,
    review,
    isAdmin = false,
    onRefresh
}: Props) {
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(0);
    const [category, setCategory] = useState('all');

    const [form, setForm] = useState<{
        transaction?: Transaction;
    } | null>(null);

    const [deleting, setDeleting] =
        useState<Transaction | null>(null);

    const [notice, setNotice] = useState('');

    const names = new Map(
        data.profiles.map(profile => [
            profile.id,
            profile.name
        ])
    );

    const rows = data.transactions
        .filter(transaction =>
            (
                !review ||
                transaction.flags.length > 0 ||
                transaction.review === 'review'
            ) &&
            (
                category === 'all' ||
                transaction.category === category
            ) &&
            [
                names.get(transaction.profileId),
                transaction.receipt,
                transaction.fund,
                transaction.rawCategory,
                transaction.date,
                transaction.id,
                transaction.flags.join(' ')
            ]
                .join(' ')
                .toLowerCase()
                .includes(query.trim().toLowerCase())
        )
        .sort((a, b) => b.date.localeCompare(a.date));

    const current = Math.min(
        page,
        Math.max(0, Math.ceil(rows.length / 25) - 1)
    );

    const exportJournal = (format: 'xlsx' | 'csv') =>
        downloadFile(
            'export/journal?format=' + format + (review ? '&only=review' : '')
        ).catch(err => setNotice((err as Error).message));

    return (
        <>
            <div className="page-head">
                <div>
                    <h1>
                        {review
                            ? 'Review kualitas data'
                            : 'Jurnal fundraising'}
                    </h1>

                    <p>
                        {review
                            ? 'Data yang ditandai masih memerlukan pemeriksaan.'
                            : 'Kelola transaksi akun ini. Perubahan nominal langsung memengaruhi rekap bersama.'}
                    </p>
                </div>

                <div className="actions">
                    <button
                        className="secondary"
                        type="button"
                        onClick={() => exportJournal('csv')}
                    >
                        Unduh CSV
                    </button>

                    <button
                        className="secondary"
                        type="button"
                        onClick={() => exportJournal('xlsx')}
                    >
                        Unduh Excel
                    </button>

                    {!review && (
                        <button
                            className="primary"
                            type="button"
                            onClick={() => setForm({})}
                        >
                            + Tambah transaksi
                        </button>
                    )}
                </div>
            </div>

            {notice && (
                <p className="success-message" role="status">
                    {notice}
                </p>
            )}

            <section className="card">
                <h2 className="j-title">
                    {review
                        ? 'Antrian pemeriksaan'
                        : <>Transaksi <span className="j-year">2026</span></>}
                </h2>

                <p>
                    Data berstatus review tidak masuk total
                    indikatif. Mengedit data tidak otomatis
                    menyetujui review Finance.
                </p>

                <div className="filters">
                    <input
                        placeholder="Cari donatur, akad, kwitansi, flag…"
                        value={query}
                        onChange={event => {
                            setQuery(event.target.value);
                            setPage(0);
                        }}
                    />

                    {role === 'galis' && (
                        <select
                            value={category}
                            onChange={event => {
                                setCategory(event.target.value);
                                setPage(0);
                            }}
                        >
                            <option value="all">
                                Semua kategori
                            </option>

                            <option value="csr">
                                CSR &amp; Grants
                            </option>

                            <option value="holding">
                                Holding
                            </option>
                        </select>
                    )}
                </div>

                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Tanggal / sumber</th>
                                <th>Nama</th>
                                <th>Kwitansi</th>
                                <th>Akad / klasifikasi</th>
                                <th>Nominal</th>
                                <th>Review</th>
                                <th>Aksi</th>
                            </tr>
                        </thead>

                        <tbody>
                            {rows
                                .slice(
                                    current * 25,
                                    current * 25 + 25
                                )
                                .map(transaction => (
                                    <tr key={transaction.id}>
                                        <td>
                                            {transaction.date || '-'}

                                            <small>
                                                {transaction.sourceRow
                                                    ? 'JURNAL baris ' +
                                                        transaction.sourceRow
                                                    : 'Input baru'}
                                            </small>
                                        </td>

                                        <td>
                                            {names.get(
                                                transaction.profileId
                                            ) || '-'}
                                        </td>

                                        <td>
                                            {transaction.receipt || '-'}
                                        </td>

                                        <td>
                                            {transaction.fund || '-'}

                                            <small>
                                                {transaction.rawCategory ||
                                                    labels[
                                                        transaction.category
                                                    ]}
                                            </small>
                                        </td>

                                        <td>
                                            {money(transaction.amountMinor)}
                                        </td>

                                        <td>
                                            {transaction.review === 'included' && !isAdmin ? (
                                                <span className="tag ok">Masuk rekap</span>
                                            ) : (
                                            <select
                                                className={'status-select' + (transaction.review === 'included' ? ' ok' : '')}
                                                aria-label="Status pengecekan"
                                                value={
                                                    transaction.review === 'included'
                                                        ? 'included'
                                                        : transaction.checkStatus || 'perlu_dicek'
                                                }
                                                onChange={async e => {
                                                    const v = e.target.value;

                                                    try {
                                                        if (v === 'included' || v === 'reopen') {
                                                            await api(
                                                                'transactions/' + encodeURIComponent(transaction.id) + '/decision',
                                                                'PATCH',
                                                                { decision: v === 'included' ? 'include' : 'reopen' }
                                                            );
                                                            setNotice(v === 'included' ? 'Baris masuk rekap.' : 'Baris dikembalikan ke review.');
                                                        } else {
                                                            await api(
                                                                'transactions/' + encodeURIComponent(transaction.id) + '/status',
                                                                'PATCH',
                                                                { checkStatus: v }
                                                            );
                                                            setNotice('Status pengecekan diperbarui.');
                                                        }

                                                        await onRefresh();
                                                    } catch (err) {
                                                        setNotice((err as Error).message);
                                                    }
                                                }}
                                            >
                                                {transaction.review === 'included' ? (
                                                    <>
                                                        <option value="included">Masuk rekap</option>
                                                        <option value="reopen">Kembalikan ke review</option>
                                                    </>
                                                ) : (
                                                    <>
                                                        <option value="perlu_dicek">Perlu dicek</option>
                                                        <option value="diproses">Sedang diproses</option>
                                                        <option value="selesai">Selesai dicek</option>
                                                        {isAdmin && <option value="included">Setujui masuk rekap</option>}
                                                    </>
                                                )}
                                            </select>
                                            )}

                                            {transaction.flags.length > 0 && (
                                                <small>
                                                    {transaction.flags
                                                        .join(', ')
                                                        .replaceAll('_', ' ')}
                                                </small>
                                            )}
                                        </td>

                                        <td>
                                            <div className="table-actions">
                                                <ActBtn label="Edit" onClick={() => setForm({ transaction })}><EditIcon /></ActBtn>

                                                <ActBtn label="Hapus" tone="danger" onClick={() => setDeleting(transaction)}><TrashIcon /></ActBtn>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>

                    {!rows.length && (
                        <p className="empty">
                            Tidak ada data sesuai filter.
                        </p>
                    )}
                </div>

                <Pagination
                    page={current}
                    total={rows.length}
                    size={25}
                    onPage={setPage}
                />
            </section>

            {form && (
                <TransactionForm
                    key={form.transaction?.id || 'new'}
                    role={role}
                    data={data}
                    transaction={form.transaction}
                    onClose={() => setForm(null)}
                    onSaved={() => {
                        setNotice(
                            'Transaksi berhasil disimpan.'
                        );

                        return onRefresh();
                    }}
                />
            )}

            {deleting && (
                <ConfirmDelete
                    title="Hapus transaksi?"
                    description={`Transaksi ${names.get(deleting.profileId) || 'donatur'} sebesar ${money(deleting.amountMinor)} akan dikeluarkan dari jurnal aktif dan rekap.`}
                    onClose={() => setDeleting(null)}
                    onDelete={() =>
                        api(
                            'transactions/' +
                            encodeURIComponent(deleting.id),
                            'DELETE'
                        )
                    }
                    onDeleted={() => {
                        setNotice(
                            'Transaksi berhasil diarsipkan.'
                        );

                        return onRefresh();
                    }}
                />
            )}
        </>
    );
}
