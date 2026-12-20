'use client';

import { useMemo, useState } from 'react';

import type {
    Category,
    Profile,
    Role,
    Workspace
} from '../../lib/types';

import { api, compact, downloadFile, labels, money } from '../../lib/format';
import { Icon } from '../dashboard/Visuals';
import Pagination from '../shared/Pagination';
import { ActBtn, EditIcon, TrashIcon, ArchiveIcon, RestoreIcon } from '../shared/ActionIcons';
import ConfirmDelete from '../shared/ConfirmDelete';
import ProspectForm from './ProspectForm';

type Props = {
    role: Role;
    data: Workspace;
    onRefresh: () => void | Promise<void>;
};

export default function Profiles({
    role,
    data,
    onRefresh
}: Props) {
    const [query, setQuery] = useState('');
    const [fund, setFund] = useState('all');
    const [status, setStatus] = useState('all');
    const [category, setCategory] = useState('all');
    const [page, setPage] = useState(0);
    const [showArchived, setShowArchived] = useState(false);
    const [archiving, setArchiving] = useState<Profile | null>(null);

    const [form, setForm] = useState<{
        profile?: Profile;
    } | null>(null);

    const [deleting, setDeleting] = useState<Profile | null>(null);
    const [notice, setNotice] = useState('');

    const personal = role === 'riani';

    const statuses = personal
        ? ['Belum dinilai', 'Baru', 'Aktif', 'Loyal', 'Tidak aktif', 'Prospek']
        : ['Belum dinilai', 'Aktif', 'Tidak aktif', 'Prospek', 'Negosiasi'];

    const funds = useMemo(
        () => [...new Set(data.profiles.flatMap(p => p.funds))].sort(),
        [data.profiles]
    );

    const filtered = data.profiles
        .filter(p =>
            (showArchived ? !!p.archivedAt : !p.archivedAt) &&
            [p.name, p.sourceId, p.interest, ...p.funds]
                .join(' ')
                .toLowerCase()
                .includes(query.trim().toLowerCase()) &&
            (status === 'all' || p.relationship === status) &&
            (fund === 'all' || p.funds.includes(fund)) &&
            (category === 'all' || p.categories.includes(category as Category))
        )
        .sort((a, b) => b.totalMinor - a.totalMinor);

    const current = Math.min(
        page,
        Math.max(0, Math.ceil(filtered.length / 20) - 1)
    );

    const txCount = (id: string) =>
        data.transactions.filter(t => t.profileId === id).length;

    const archivedCount = data.profiles.filter(p => p.archivedAt).length;

    const restore = async (p: Profile) => {
        try {
            await api('profiles/' + encodeURIComponent(p.id), 'PATCH', { archived: false });
            setNotice('Profil dipulihkan.');
            await onRefresh();
        } catch (err) {
            setNotice((err as Error).message);
        }
    };

    const cards = [
        [
            personal ? 'Profil donatur' : 'Profil mitra',
            data.profiles.length
        ],
        [
            'Catatan masuk indikatif',
            data.transactions.filter(t => t.review === 'included').length
        ],
        [
            'Total dana indikatif',
            money(data.profiles.reduce((s, p) => s + p.totalMinor, 0))
        ]
    ];

    return (
        <>
            <div className="page-head">
                <div>
                    <div className="eyebrow">
                        {personal ? 'Individual' : 'Corporate'} fundraising
                    </div>

                    <h1>
                        {personal ? 'Donatur personal' : 'Donatur perusahaan'}
                    </h1>

                    <p>
                        {personal
                            ? 'Kelola hubungan, minat, dan riwayat donatur individu.'
                            : 'Kelola hubungan CSR, grants, holding dan prospek mitra.'}
                    </p>
                </div>

                <div className="actions">
                    <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                            downloadFile('export/rekap?format=xlsx')
                                .catch(err => setNotice((err as Error).message))
                        }
                    >
                        Unduh rekap per bulan
                    </button>

                    <button
                        type="button"
                        className="primary"
                        onClick={() => {
                            setNotice('');
                            setForm({});
                        }}
                    >
                        + Tambah prospek
                    </button>
                </div>
            </div>

            {notice && (
                <p className="success-message" role="status">
                    {notice}
                </p>
            )}

            {(() => {
                const live = data.profiles.filter(p => !p.archivedAt);
                const byStatus = statuses.map(st => ({ st, n: live.filter(p => p.relationship === st).length }));
                const peak = Math.max(1, ...byStatus.map(x => x.n));
                const top = [...byStatus].sort((x, y) => y.n - x.n)[0];
                const included = data.transactions.filter(t => t.review === 'included').length;
                const allTx = data.transactions.length;
                const share = allTx ? included / allTx * 100 : 0;
                const totalMinor = data.profiles.reduce((sum, p) => sum + p.totalMinor, 0);

                return (
                    <div className="fu-stats three">
                        <section className="fu-stat">
                            <div className="fu-stat-head">
                                <strong>{live.length.toLocaleString('id-ID')}</strong>
                                <i><Icon name="users" size={20} /></i>
                            </div>

                            <span className="fu-stat-label">{personal ? 'Profil donatur' : 'Profil mitra'}</span>

                            <div className="fu-bars" aria-hidden="true" title="Sebaran status hubungan">
                                {byStatus.map((x, i) => (
                                    <b key={x.st} title={x.st + ': ' + x.n} style={{ height: 14 + x.n / peak * 44 + 'px', animationDelay: i * 50 + 'ms' }} />
                                ))}
                            </div>

                            <small>Terbanyak <b>{top?.st}</b> ({top?.n ?? 0}) · tiap batang = satu status</small>
                        </section>

                        <section className="fu-stat gold">
                            <div className="fu-stat-head">
                                <strong>{included.toLocaleString('id-ID')}</strong>
                                <i><Icon name="receipt" size={20} /></i>
                            </div>

                            <span className="fu-stat-label">Catatan masuk indikatif</span>

                            <div className="fu-progress"><span style={{ width: share + '%' }} /></div>

                            <small>{share.toFixed(0)}% dari {allTx.toLocaleString('id-ID')} catatan sudah masuk rekap</small>
                        </section>

                        <section className="fu-stat blue">
                            <div className="fu-stat-head">
                                <strong className="money-lg">Rp{compact(totalMinor)}</strong>
                                <i><Icon name="coin" size={20} /></i>
                            </div>

                            <span className="fu-stat-label">Total dana indikatif</span>

                            <small>{money(totalMinor)} · 2026, akun ini</small>
                        </section>
                    </div>
                );
            })()}

            <section className="card">
                <h2>
                    {personal
                        ? 'Database individu'
                        : 'Database perusahaan'}
                </h2>

                <p>
                    Status hubungan ditetapkan manual.
                    Nominal berasal dari jurnal yang masuk rekap.
                </p>

                <div className="filters">
                    <input
                        placeholder="Cari nama / ID / minat…"
                        value={query}
                        onChange={e => {
                            setQuery(e.target.value);
                            setPage(0);
                        }}
                    />

                    <select
                        value={fund}
                        onChange={e => {
                            setFund(e.target.value);
                            setPage(0);
                        }}
                    >
                        <option value="all">Semua akad</option>

                        {funds.map(f => (
                            <option key={f}>{f}</option>
                        ))}
                    </select>

                    <select
                        value={status}
                        onChange={e => {
                            setStatus(e.target.value);
                            setPage(0);
                        }}
                    >
                        <option value="all">Semua status</option>

                        {statuses.map(s => (
                            <option key={s}>{s}</option>
                        ))}
                    </select>

                    {archivedCount > 0 && (
                        <label className="check-inline">
                            <input
                                type="checkbox"
                                checked={showArchived}
                                onChange={e => {
                                    setShowArchived(e.target.checked);
                                    setPage(0);
                                }}
                            />
                            Arsip ({archivedCount})
                        </label>
                    )}

                    {!personal && (
                        <select
                            value={category}
                            onChange={e => {
                                setCategory(e.target.value);
                                setPage(0);
                            }}
                        >
                            <option value="all">Semua klasifikasi</option>
                            <option value="csr">CSR &amp; Grants</option>
                            <option value="holding">Holding</option>
                        </select>
                    )}
                </div>

                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Nama / ID sumber</th>

                                <th>
                                    {personal ? 'Minat / akad' : 'Klasifikasi'}
                                </th>

                                <th>Frekuensi</th>
                                <th>Terakhir</th>
                                <th>Nominal</th>
                                <th>Status</th>
                                <th>Aksi</th>
                            </tr>
                        </thead>

                        <tbody>
                            {filtered
                                .slice(current * 20, current * 20 + 20)
                                .map(p => (
                                    <tr key={p.id}>
                                        <td>
                                            <b>{p.name}</b>

                                            <small>
                                                {p.sourceId || 'ID belum tersedia'}
                                            </small>
                                        </td>

                                        <td>
                                            {personal
                                                ? (
                                                    p.interest ||
                                                    p.funds.slice(0, 2).join(', ') ||
                                                    '-'
                                                )
                                                : p.categories.map(c => labels[c]).join(', ')}
                                        </td>

                                        <td>{p.count}</td>
                                        <td>{p.last || '-'}</td>
                                        <td>{money(p.totalMinor)}</td>

                                        <td>
                                            <select
                                                className="status-select"
                                                aria-label={'Status ' + p.name}
                                                value={p.relationship}
                                                disabled={!!p.archivedAt}
                                                onChange={async e => {
                                                    try {
                                                        await api(
                                                            'profiles/' + encodeURIComponent(p.id),
                                                            'PATCH',
                                                            { relationship: e.target.value }
                                                        );
                                                        setNotice('Status ' + p.name + ' diperbarui.');
                                                        await onRefresh();
                                                    } catch (err) {
                                                        setNotice((err as Error).message);
                                                    }
                                                }}
                                            >
                                                {statuses.map(s => (
                                                    <option key={s}>{s}</option>
                                                ))}
                                            </select>
                                        </td>

                                        <td>
                                            <div className="table-actions">
                                                <ActBtn label="Detail / Edit" onClick={() => { setNotice(''); setForm({ profile: p }); }}><EditIcon /></ActBtn>

                                                {p.archivedAt ? (
                                                    <ActBtn label="Pulihkan" onClick={() => restore(p)}><RestoreIcon /></ActBtn>
                                                ) : txCount(p.id) > 0 ? (
                                                    <ActBtn label="Arsipkan (riwayat tetap aman)" tone="danger" onClick={() => { setNotice(''); setArchiving(p); }}><ArchiveIcon /></ActBtn>
                                                ) : (
                                                    <ActBtn label="Hapus" tone="danger" onClick={() => { setNotice(''); setDeleting(p); }}><TrashIcon /></ActBtn>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>

                    {!filtered.length && (
                        <p className="empty">
                            Tidak ada hasil.
                        </p>
                    )}
                </div>

                <Pagination
                    page={current}
                    total={filtered.length}
                    size={20}
                    onPage={setPage}
                />
            </section>

            {form && (
                <ProspectForm
                    key={form.profile?.id || 'new'}
                    role={role}
                    profile={form.profile}
                    transactions={data.transactions}
                    onClose={() => setForm(null)}
                    onSaved={() => {
                        setNotice('Profil berhasil disimpan.');
                        return onRefresh();
                    }}
                />
            )}

            {deleting && (
                <ConfirmDelete
                    title="Hapus profil?"
                    description={`Profil ${deleting.name} belum punya transaksi, jadi aman dihapus (misalnya salah input atau duplikat).`}
                    onClose={() => setDeleting(null)}
                    onDelete={() =>
                        api(
                            'profiles/' + encodeURIComponent(deleting.id),
                            'DELETE'
                        )
                    }
                    onDeleted={() => {
                        setNotice('Profil dihapus.');
                        return onRefresh();
                    }}
                />
            )}

            {archiving && (
                <ConfirmDelete
                    title="Arsipkan profil?"
                    description={`${archiving.name} punya ${txCount(archiving.id)} transaksi. Profil disembunyikan dari daftar, tetapi riwayat dan total donasinya tetap masuk rekap.`}
                    note="Bisa dipulihkan kapan saja lewat filter Arsip."
                    confirmLabel="Arsipkan"
                    busyLabel="Mengarsipkan..."
                    onClose={() => setArchiving(null)}
                    onDelete={() =>
                        api(
                            'profiles/' + encodeURIComponent(archiving.id),
                            'PATCH',
                            { archived: true }
                        )
                    }
                    onDeleted={() => {
                        setNotice('Profil diarsipkan.');
                        return onRefresh();
                    }}
                />
            )}
        </>
    );
}
