'use client';

import { useEffect, useMemo, useState } from 'react';

import type { Workspace } from '../../lib/types';
import { api, labels, money } from '../../lib/format';
import Pagination from '../shared/Pagination';
import Popup from '../shared/Popup';
import { ActBtn, EditIcon, TrashIcon, KeyIcon } from '../shared/ActionIcons';

export const CHECK_LABELS: Record<string, string> = {
    perlu_dicek: 'Perlu dicek',
    diproses: 'Sedang diproses',
    selesai: 'Selesai dicek'
};

type AdminData = {
    akadTypes: string[];
    akad: { fund: string; count: number; amountMinor: number; type: string }[];
    audit: AuditEntry[];
    activity: { actor: string; name: string; role: string; count: number; lastAt: string; lastAction: string }[];
    users: StaffUser[];
    roles: RoleRow[];
    inbox?: { id: string; at: string; username: string; name: string; read: boolean; changes: { field: string; label: string; from: string; to: string }[] }[];
    unread?: number;
};

type AuditEntry = {
    at: string; action: string; id: string; role: string; actor: string; actorName: string;
    label: string; amountMinor: number | null; date: string | null;
    changes: { field: string; before: unknown; after: unknown }[];
};

type StaffUser = {
    id: string; username: string; name: string; scope: string; active: boolean;
    phone?: string; position?: string; lastLoginAt?: string;
    email?: string; status?: string; roleId?: string; roleName?: string; mustChange?: boolean; resetCount?: number;
};

type RoleRow = { id: string; name: string; base: string; builtin: boolean; users: number; status?: string };

const baseNames: Record<string, string> = {
    riani: 'Individual (donatur personal)',
    galis: 'Corporate (CSR, grants, holding)',
    admin: 'Admin (akses penuh)'
};

const fieldNames: Record<string, string> = {
    name: 'Nama', amountMinor: 'Nominal', date: 'Tanggal', category: 'Kategori', fund: 'Akad / dana',
    note: 'Catatan', relationship: 'Status', checkStatus: 'Pengecekan', review: 'Review', receipt: 'Kwitansi',
    phone: 'Telp', address: 'Alamat'
};

const showValue = (field: string, v: unknown) =>
    v === null || v === undefined || v === '' ? '-'
        : field === 'amountMinor' ? money(Number(v))
            : field === 'category' ? (labels as Record<string, string>)[String(v)] || String(v)
                : String(v);

type Props = {
    view: 'review' | 'akad' | 'audit' | 'users' | 'roles';
    data: Workspace;
    onRefresh: () => void | Promise<void>;
};

const actionNames: Record<string, string> = {
    create_transaction: 'Tambah transaksi',
    update_transaction: 'Ubah transaksi',
    delete_transaction: 'Hapus transaksi',
    create_profile: 'Tambah profil',
    update_profile: 'Ubah profil',
    delete_profile: 'Hapus profil',
    check_status: 'Ubah status pengecekan',
    decision_include: 'Setujui masuk rekap',
    decision_reopen: 'Kembalikan ke review',
    akad_map: 'Petakan akad',
    create_user: 'Tambah akun staf',
    update_user: 'Ubah akun staf',
    update_own_profile: 'Ubah profil akun sendiri',
    disable_user: 'Nonaktifkan akun staf',
    reset_password: 'Reset password staf',
    delete_user: 'Hapus akun staf',
    send_reminder: 'Kirim pengingat WhatsApp',
    create_role: 'Tambah peran',
    delete_role: 'Hapus peran',
    change_password: 'Ganti password sendiri',
    set_template: 'Ubah template pesan'
};

export default function AdminPanel({ view, data, onRefresh }: Props) {
    const [admin, setAdmin] = useState<AdminData | null>(null);
    const [mode, setMode] = useState<'review' | 'all'>('review');
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(0);
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState('');
    const [fActor, setFActor] = useState('');
    const [fAction, setFAction] = useState('');
    const [fQuery, setFQuery] = useState('');
    const blank = { name: '', username: '', email: '', password: '123456', roleId: 'riani' };
    const [form, setForm] = useState(blank);
    const [showUserModal, setShowUserModal] = useState(false);
    const [showRoleModal, setShowRoleModal] = useState(false);
    const [roleForm, setRoleForm] = useState<{ name: string; base: string; status?: string }>({ name: '', base: 'riani' });
    const [confirmRole, setConfirmRole] = useState('');
    const [editRole, setEditRole] = useState('');
    const [editUser, setEditUser] = useState<{ id: string; name: string; username: string; email: string; roleId: string; status: string; phone: string; position: string } | null>(null);

    const saveUser = async () => {
        if (!editUser) return;
        setBusy('edit'); setNotice('');
        try {
            const body: Record<string, string> = {
                name: editUser.name, email: editUser.email, phone: editUser.phone, position: editUser.position,
                username: editUser.username, roleId: editUser.roleId, status: editUser.status
            };
            await api('users/' + editUser.id, 'PATCH', body);
            setEditUser(null);
            await loadAdmin();
            setNotice('Akun diperbarui. Kalau username berubah, orangnya perlu login ulang.');
        } catch (err) { setNotice((err as Error).message); }
        finally { setBusy(''); }
    };
    const [reset, setReset] = useState<{ id: string; password: string } | null>(null);

    const [confirmDel, setConfirmDel] = useState('');

    const submitRole = async () => {
        setBusy('role'); setNotice('');
        try {
            if (editRole) {
                await api('roles/' + editRole, 'PATCH', roleForm);
                setShowRoleModal(false);
                setNotice('Peran diperbarui.');
            } else {
                await api('roles', 'POST', roleForm);
                setNotice('Peran ditambahkan dan langsung muncul di pilihan akun.');
            }

            setRoleForm({ name: '', base: 'riani' });
            setEditRole('');
            await loadAdmin();
        } catch (err) { setNotice((err as Error).message); }
        finally { setBusy(''); }
    };

    const patchRole = async (id: string, body: object) => {
        setBusy(id); setNotice('');
        try { await api('roles/' + id, 'PATCH', body); await loadAdmin(); setNotice('Tersimpan.'); }
        catch (err) { setNotice((err as Error).message); }
        finally { setBusy(''); }
    };

    const removeRole = async (id: string) => {
        setBusy(id); setNotice('');
        try { await api('roles/' + id, 'DELETE'); setConfirmRole(''); await loadAdmin(); setNotice('Peran dihapus.'); }
        catch (err) { setNotice((err as Error).message); }
        finally { setBusy(''); }
    };

    const removeUser = async (id: string) => {
        setBusy(id); setNotice('');
        try { await api('users/' + id, 'DELETE'); setConfirmDel(''); setNotice('Akun dihapus. Riwayat aktivitasnya tetap tersimpan.'); await loadAdmin(); }
        catch (err) { setNotice((err as Error).message); }
        finally { setBusy(''); }
    };

    const submitUser = async () => {
        setBusy('user'); setNotice('');
        try {
            await api('users', 'POST', form);
            setForm(blank);
            setShowUserModal(false);
            setNotice('Akun dibuat. Berikan username dan password awal ke orangnya; dia akan diminta membuat password sendiri saat login pertama.');
            await loadAdmin();
        } catch (err) { setNotice((err as Error).message); }
        finally { setBusy(''); }
    };

    const patchUser = async (id: string, body: object) => {
        setBusy(id); setNotice('');
        try { await api('users/' + id, 'PATCH', body); setReset(null); setNotice('Tersimpan.'); await loadAdmin(); }
        catch (err) { setNotice((err as Error).message); }
        finally { setBusy(''); }
    };

    const loadAdmin = () =>
        api<AdminData>('admin')
            .then(setAdmin)
            .catch(err => setNotice((err as Error).message));

    useEffect(() => {
        if (view !== 'review') void loadAdmin();
    }, [view]);

    const names = useMemo(
        () => new Map(data.profiles.map(p => [p.id, p.name])),
        [data.profiles]
    );

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();

        return data.transactions
            .filter(t => mode === 'all' || t.review === 'review')
            .filter(t =>
                !q ||
                [names.get(t.profileId), t.fund, t.receipt, t.rawCategory, ...t.flags]
                    .join(' ')
                    .toLowerCase()
                    .includes(q)
            )
            .sort((a, b) => (a.sourceRow ?? 1e9) - (b.sourceRow ?? 1e9));
    }, [data.transactions, mode, query, names]);

    const waiting = data.transactions.filter(t => t.review === 'review').length;
    const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 25) - 1));

    async function run(id: string, path: string, method: string, body: unknown, ok: string) {
        setBusy(id);
        setNotice('');

        try {
            await api(path, method, body);
            setNotice(ok);
            await onRefresh();
            if (view !== 'review') await loadAdmin();
        } catch (err) {
            setNotice((err as Error).message);
        } finally {
            setBusy('');
        }
    }

    const titles = {
        review: ['Antrean review', 'Periksa baris yang ditahan, ubah status pengecekan, lalu setujui masuk rekap bila sudah benar.'],
        akad: ['Pemetaan akad', 'Satukan nilai kolom AKAD yang campur aduk ke jenis dana standar. Aslinya tidak diubah.'],
        audit: ['Pantau aktivitas', 'Siapa mengubah apa dan kapan. Telusuri laporan yang salah sampai ke akun yang menginputnya.'],
        users: ['Kelola akun', 'Tambah karyawan, atur status (aktif, cuti, nonaktif), dan bantu yang lupa password. Setiap perubahan tercatat atas nama akunnya.'],
        roles: ['Kelola peran', 'Buat peran baru kapan saja. Peran langsung muncul di pilihan saat menambah atau mengubah akun.']
    }[view];

    return (
        <>
            <div className="page-head">
                <div>
                    <div className="eyebrow">Admin</div>
                    <h1>{titles[0]}</h1>
                    <p>{titles[1]}</p>
                </div>
            </div>

            {notice && <p className="success-message" role="status">{notice}</p>}

            {view === 'review' && (
                <section className="card">
                    <div className="filters">
                        <div className="seg" role="tablist">
                            <button
                                type="button"
                                className={mode === 'review' ? 'on' : ''}
                                onClick={() => { setMode('review'); setPage(0); }}
                            >
                                Menunggu review ({waiting})
                            </button>
                            <button
                                type="button"
                                className={mode === 'all' ? 'on' : ''}
                                onClick={() => { setMode('all'); setPage(0); }}
                            >
                                Semua baris
                            </button>
                        </div>

                        <input
                            placeholder="Cari nama, akad, kwitansi, flag…"
                            value={query}
                            onChange={e => { setQuery(e.target.value); setPage(0); }}
                        />
                    </div>

                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Tanggal</th>
                                    <th>Donatur / mitra</th>
                                    <th>Akad / klasifikasi</th>
                                    <th>Nominal</th>
                                    <th>Catatan sistem</th>
                                    <th>Status</th>
                                    <th>Keputusan</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows.slice(current * 25, current * 25 + 25).map(t => (
                                    <tr key={t.id}>
                                        <td>
                                            {t.date || '-'}
                                            <small>{t.sourceRow ? 'baris ' + t.sourceRow : 'input baru'}</small>
                                        </td>
                                        <td>{names.get(t.profileId) || '-'}</td>
                                        <td>
                                            {t.fund || '-'}
                                            <small>{t.rawCategory || labels[t.category]}</small>
                                        </td>
                                        <td>{money(t.amountMinor)}</td>
                                        <td>
                                            <small>{t.flags.join(', ').replaceAll('_', ' ') || '-'}</small>
                                        </td>
                                        <td>
                                            {t.review === 'review' ? (
                                                <select
                                                    className="status-select"
                                                    value={t.checkStatus || 'perlu_dicek'}
                                                    disabled={busy === t.id}
                                                    onChange={e =>
                                                        run(t.id, `transactions/${encodeURIComponent(t.id)}/status`, 'PATCH',
                                                            { checkStatus: e.target.value }, 'Status diperbarui.')
                                                    }
                                                >
                                                    {Object.entries(CHECK_LABELS).map(([v, l]) => (
                                                        <option key={v} value={v}>{l}</option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <span className="tag">Masuk rekap</span>
                                            )}
                                        </td>
                                        <td>
                                            {t.review === 'review' ? (
                                                <button
                                                    type="button"
                                                    className="text-button"
                                                    disabled={busy === t.id}
                                                    onClick={() =>
                                                        run(t.id, `transactions/${encodeURIComponent(t.id)}/decision`, 'PATCH',
                                                            { decision: 'include' }, 'Baris masuk rekap.')
                                                    }
                                                >
                                                    Setujui masuk rekap
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="text-button destructive"
                                                    disabled={busy === t.id}
                                                    onClick={() =>
                                                        run(t.id, `transactions/${encodeURIComponent(t.id)}/decision`, 'PATCH',
                                                            { decision: 'reopen' }, 'Baris dikembalikan ke review.')
                                                    }
                                                >
                                                    Kembalikan
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {!rows.length && <p className="empty">Tidak ada baris.</p>}
                    </div>

                    <Pagination page={current} total={rows.length} size={25} onPage={setPage} />
                </section>
            )}

            {view === 'akad' && (
                <section className="card">
                    {!admin ? <p>Memuat…</p> : (
                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Nilai di kolom AKAD</th>
                                        <th>Baris</th>
                                        <th>Nominal</th>
                                        <th>Jenis dana standar</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {admin.akad.map(a => (
                                        <tr key={a.fund}>
                                            <td><b>{a.fund}</b></td>
                                            <td>{a.count}</td>
                                            <td>{money(a.amountMinor)}</td>
                                            <td>
                                                <select
                                                    className="status-select"
                                                    value={a.type}
                                                    disabled={busy === a.fund}
                                                    onChange={e =>
                                                        run(a.fund, 'akad-map', 'PATCH',
                                                            { fund: a.fund, type: e.target.value }, 'Pemetaan disimpan.')
                                                    }
                                                >
                                                    <option value="">Belum dipetakan</option>
                                                    {admin.akadTypes.map(t => <option key={t}>{t}</option>)}
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {view === 'users' && (
                <>
                    <section className="card">
                        <div className="d5-card-head">
                            <div>
                                <h2>Daftar akun</h2>
                                <p>Tambah karyawan baru, atur peran, dan bantu yang lupa password.</p>
                            </div>

                            <div className="d5-hero-tools">
                                <button className="d5-btn neon" onClick={() => { setNotice(''); setShowUserModal(true); }}>
                                    + Tambah akun
                                </button>
                            </div>
                        </div>

                        {admin && (admin.inbox || []).length > 0 && (
                            <div className="profile-feed">
                                <div className="profile-feed-head">
                                    <b>Perubahan profil terbaru{(admin.unread || 0) > 0 ? ` · ${admin.unread} baru` : ''}</b>
                                    {(admin.unread || 0) > 0 && (
                                        <button className="d5-btn ghost" onClick={async () => { await api('inbox/read', 'POST'); await loadAdmin(); await onRefresh(); }}>Tandai sudah dibaca</button>
                                    )}
                                </div>

                                {(admin.inbox || []).slice(0, 5).map(item => (
                                    <div key={item.id} className={'profile-item' + (item.read ? '' : ' unread')}>
                                        <b>{item.name}</b> <small>({item.username}) · {new Date(item.at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
                                        <ul>
                                            {item.changes.map((c, i) => <li key={i}>{c.label}: <s>{c.from || '-'}</s> → <b>{c.to || '-'}</b></li>)}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        )}

                        {!admin ? <p>Memuat…</p> : (
                            <div className="table-wrap">
                                <table>
                                    <thead><tr><th>Nama</th><th>Username</th><th>Kontak</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
                                    <tbody>
                                        {admin.users.map(u => (
                                            <tr key={u.id}>
                                                <td>
                                                    <b>{u.name}</b>
                                                    {u.email && <small>{u.email}</small>}
                                                </td>
                                                <td>{u.username}</td>
                                                <td>
                                                    {u.phone || u.email ? (
                                                        <>
                                                            {u.phone && <span>{u.phone}</span>}
                                                            {u.position && <small>{u.position}</small>}
                                                        </>
                                                    ) : <span className="muted">-</span>}
                                                    {!u.phone && u.position && <small>{u.position}</small>}
                                                    <small>{u.lastLoginAt ? 'Terakhir masuk ' + new Date(u.lastLoginAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Belum pernah masuk'}</small>
                                                </td>
                                                <td>{u.roleName}</td>
                                                <td>
                                                    <span className={'tag ' + (({ leave: 'warning', inactive: 'muted', resigned: 'danger' } as Record<string, string>)[u.status || 'active'] || 'ok')}>
                                                        {({ leave: 'Cuti', inactive: 'Nonaktif', resigned: 'Resign' } as Record<string, string>)[u.status || 'active'] || 'Aktif'}
                                                    </span>

                                                    {u.mustChange && <small>Belum ganti password</small>}
                                                    {(u.resetCount || 0) >= 3 && <small>Sering lupa · direset {u.resetCount}×</small>}
                                                    {(u.resetCount || 0) > 0 && (u.resetCount || 0) < 3 && <small>Direset {u.resetCount}×</small>}
                                                </td>
                                                <td>
                                                    {reset?.id === u.id ? (
                                                        <span className="check-inline">
                                                            <input type="text" placeholder="Password sementara" value={reset.password} onChange={e => setReset({ id: u.id, password: e.target.value })} />
                                                            <button className="primary" disabled={busy === u.id} onClick={() => patchUser(u.id, { password: reset.password })}>Simpan</button>
                                                            <button className="secondary" onClick={() => setReset(null)}>Batal</button>
                                                        </span>
                                                    ) : (
                                                        <span className="check-inline">
                                                            <ActBtn label="Ubah" onClick={() => { setNotice(''); setEditUser({ id: u.id, name: u.name, username: u.username, email: u.email || '', roleId: u.roleId || u.scope, status: u.status || 'active', phone: u.phone || '', position: u.position || '' }); }}><EditIcon /></ActBtn>
                                                            <ActBtn label="Reset password" onClick={() => setReset({ id: u.id, password: '123456' })}><KeyIcon /></ActBtn>
                                                            <ActBtn label="Hapus" tone="danger" onClick={() => setConfirmDel(u.id)}><TrashIcon /></ActBtn>
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>

                    {confirmDel && (() => {
                        const target = admin?.users.find(u => u.id === confirmDel);

                        if (!target) return null;

                        const protectedAdmin = false;

                        return (
                            <Popup
                                title={protectedAdmin ? 'Akun ini tidak bisa dihapus' : 'Hapus akun?'}
                                onClose={() => setConfirmDel('')}
                            >
                                <div className="pw-form">
                                    {protectedAdmin ? (
                                        <p>Akun Admin utama adalah satu-satunya pintu untuk mengelola sistem. Kalau dihapus, tidak ada lagi yang bisa menambah akun atau mengatur peran. Kalau ingin ada admin lain, buat akun baru dengan peran Admin.</p>
                                    ) : (
                                        <>
                                            <p>Kamu akan menghapus akun <b>{target.name}</b> ({target.username}).</p>
                                            <p>Orang ini langsung tidak bisa login lagi. Riwayat aktivitasnya tetap tersimpan di Pantau aktivitas, dan data donasi yang pernah dia input tidak ikut terhapus. Akun yang sudah dihapus tidak bisa dikembalikan dari aplikasi.</p>
                                            <p>Kalau cuma ingin menghentikan akses sementara, pakai status Cuti atau Nonaktif lewat tombol Ubah.</p>
                                        </>
                                    )}

                                    {notice && <p className="error" role="alert">{notice}</p>}

                                    <div className="modal-actions">
                                        <button className="d5-btn ghost" onClick={() => setConfirmDel('')}>{protectedAdmin ? 'Mengerti' : 'Batal'}</button>

                                        {!protectedAdmin && (
                                            <button className="d5-btn danger-btn" disabled={busy === target.id} onClick={() => removeUser(target.id)}>
                                                Ya, tetap hapus
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </Popup>
                        );
                    })()}

                    {editUser && (
                        <Popup
                            title="Ubah akun"
                            subtitle="Password tidak diubah di sini. Untuk itu pakai Reset password."
                            onClose={() => setEditUser(null)}
                        >
                            <div className="pw-form">
                                <label>Nama lengkap
                                    <input value={editUser.name} onChange={e => setEditUser({ ...editUser, name: e.target.value })} />
                                </label>

                                <label>Username
                                    <input value={editUser.username} onChange={e => setEditUser({ ...editUser, username: e.target.value.toLowerCase() })} autoComplete="off" />
                                </label>

                                <label>Email
                                    <input type="email" value={editUser.email} onChange={e => setEditUser({ ...editUser, email: e.target.value })} placeholder="mis. dewi@gmail.com" autoComplete="off" />
                                </label>

                                <label>No. WhatsApp
                                    <input value={editUser.phone} onChange={e => setEditUser({ ...editUser, phone: e.target.value })} placeholder="mis. 0812 3456 7890" autoComplete="off" />
                                </label>

                                <label>Jabatan
                                    <input value={editUser.position} onChange={e => setEditUser({ ...editUser, position: e.target.value })} placeholder="mis. Fundraising Officer" autoComplete="off" />
                                </label>

                                <label>Peran
                                    <select value={editUser.roleId} onChange={e => setEditUser({ ...editUser, roleId: e.target.value })}>
                                        {(admin?.roles || []).filter(r => r.status !== 'inactive' || r.id === editUser.roleId).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                                    </select>
                                </label>

                                <label>Status
                                    <select value={editUser.status} onChange={e => setEditUser({ ...editUser, status: e.target.value })}>
                                        <option value="active">Aktif</option>
                                        <option value="leave">Cuti (tidak bisa login sementara)</option>
                                        <option value="inactive">Nonaktif</option>
                                        <option value="resigned">Resign</option>
                                    </select>
                                </label>

                                {notice && <p className="error" role="alert">{notice}</p>}

                                <div className="modal-actions">
                                    <button className="d5-btn ghost" onClick={() => setEditUser(null)}>Batal</button>
                                    <button className="d5-btn neon" disabled={busy === 'edit'} onClick={saveUser}>
                                        {busy === 'edit' ? 'Menyimpan…' : 'Simpan'}
                                    </button>
                                </div>
                            </div>
                        </Popup>
                    )}

                    {showUserModal && (
                        <Popup
                            title="Tambah akun"
                            subtitle="Password awal hanya sementara. Orangnya wajib menggantinya saat login pertama."
                            onClose={() => setShowUserModal(false)}
                        >
                            <div className="pw-form">
                                <label>Nama lengkap
                                    <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="mis. Dewi Lestari" />
                                </label>

                                <label>Username
                                    <input value={form.username} onChange={e => setForm({ ...form, username: e.target.value.toLowerCase() })} placeholder="mis. dewi" autoComplete="off" />
                                </label>

                                <label>Email Gmail <small>(wajib)</small>
                                    <input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="mis. dewi@gmail.com" autoComplete="off" />
                                </label>

                                <label>Password awal <small>(minimal 6 karakter)</small>
                                    <input type="text" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} autoComplete="off" />
                                </label>

                                <label>Peran
                                    <select value={form.roleId} onChange={e => setForm({ ...form, roleId: e.target.value })}>
                                        {(admin?.roles || []).filter(r => r.status !== 'inactive').map(r => <option key={r.id} value={r.id}>{r.builtin ? r.name : `${r.name} (akses ${r.base === 'admin' ? 'Admin' : r.base === 'galis' ? 'Corporate' : 'Individual'})`}</option>)}
                                    </select>
                                </label>

                                {notice && <p className="error" role="alert">{notice}</p>}

                                <div className="modal-actions">
                                    <button className="d5-btn ghost" onClick={() => setShowUserModal(false)}>Batal</button>
                                    <button className="d5-btn neon" disabled={busy === 'user'} onClick={submitUser}>
                                        {busy === 'user' ? 'Menyimpan…' : 'Tambah akun'}
                                    </button>
                                </div>
                            </div>
                        </Popup>
                    )}

                </>
            )}

            {view === 'roles' && (
                <>
                    <section className="card">
                        <div className="d5-card-head">
                            <div>
                                <h2>Daftar peran</h2>
                                <p>Peran bawaan tidak bisa dihapus. Peran buatan sendiri bisa dihapus selama tidak dipakai akun.</p>
                            </div>

                            <div className="d5-hero-tools">
                                <button className="d5-btn neon" onClick={() => { setNotice(''); setEditRole(''); setRoleForm({ name: '', base: 'riani' }); setShowRoleModal(true); }}>
                                    + Tambah peran
                                </button>
                            </div>
                        </div>

                        <div className="table-wrap">
                            <table>
                                <thead><tr><th>Peran</th><th>Akun</th><th>Status</th><th>Aksi</th></tr></thead>
                                <tbody>
                                    {(admin?.roles || []).map(r => (
                                        <tr key={r.id}>
                                            <td><b>{r.name}</b></td>
                                            <td>{r.users} akun</td>
                                            <td>
                                                <span className={'tag ' + (r.status === 'inactive' ? 'muted' : 'ok')}>
                                                    {r.status === 'inactive' ? 'Nonaktif' : 'Aktif'}
                                                </span>
                                            </td>
                                            <td>
                                                <span className="check-inline">
                                                    <ActBtn label="Ubah" onClick={() => { setNotice(''); setEditRole(r.id); setRoleForm({ name: r.name, base: r.base, status: r.status || 'active' }); setShowRoleModal(true); }}><EditIcon /></ActBtn>
                                                    {!r.builtin && (
                                                        <ActBtn label="Hapus" tone="danger" onClick={() => setConfirmRole(r.id)}><TrashIcon /></ActBtn>
                                                    )}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {confirmRole && (() => {
                        const target = admin?.roles.find(r => r.id === confirmRole);

                        if (!target) return null;

                        const blocked = target.builtin || target.users > 0;

                        return (
                            <Popup
                                title={blocked ? 'Peran ini belum bisa dihapus' : 'Hapus peran?'}
                                onClose={() => setConfirmRole('')}
                            >
                                <div className="pw-form">
                                    {target.builtin ? (
                                        <p>Peran <b>{target.name}</b> adalah salah satu dari tiga tingkat akses sistem. Kalau dihapus, semua akun yang memakainya kehilangan akses. Kamu tetap bisa mengubah namanya lewat tombol Ubah.</p>
                                    ) : target.users > 0 ? (
                                        <p>Peran <b>{target.name}</b> masih dipakai {target.users} akun. Pindahkan akun-akun itu ke peran lain dulu lewat Kelola akun, baru peran ini bisa dihapus.</p>
                                    ) : (
                                        <p>Kamu akan menghapus peran <b>{target.name}</b>. Belum ada akun yang memakainya. Peran yang sudah dihapus tidak bisa dikembalikan, tapi kamu bisa membuatnya lagi kapan saja.</p>
                                    )}

                                    {notice && <p className="error" role="alert">{notice}</p>}

                                    <div className="modal-actions">
                                        <button className="d5-btn ghost" onClick={() => setConfirmRole('')}>{blocked ? 'Mengerti' : 'Batal'}</button>

                                        {!blocked && (
                                            <button className="d5-btn danger-btn" disabled={busy === target.id} onClick={() => removeRole(target.id)}>
                                                Ya, tetap hapus
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </Popup>
                        );
                    })()}

                    {showRoleModal && (
                        <Popup
                            title={editRole ? 'Ubah peran' : 'Tambah peran'}
                            subtitle={editRole ? 'Ubah nama atau status peran ini.' : 'Pilih akses dasar: peran ini akan bisa melihat dan mengubah data sesuai akses itu.'}
                            onClose={() => setShowRoleModal(false)}
                        >
                            <div className="pw-form">
                                <label>Nama peran
                                    <input value={roleForm.name} onChange={e => setRoleForm({ ...roleForm, name: e.target.value })} placeholder="mis. Fundraiser Event" />
                                </label>

                                {!editRole && (
                                    <label>Akses dasar
                                        <select value={roleForm.base} onChange={e => setRoleForm({ ...roleForm, base: e.target.value })}>
                                            {Object.entries(baseNames).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                        </select>
                                    </label>
                                )}

                                {editRole && !(admin?.roles || []).find(r => r.id === editRole)?.builtin && (
                                    <label>Status
                                        <select value={roleForm.status || 'active'} onChange={e => setRoleForm({ ...roleForm, status: e.target.value })}>
                                            <option value="active">Aktif</option>
                                            <option value="inactive">Nonaktif (tidak muncul di pilihan akun baru)</option>
                                        </select>
                                    </label>
                                )}

                                {notice && <p className="success-message" role="status">{notice}</p>}

                                <div className="modal-actions">
                                    <button className="d5-btn ghost" onClick={() => setShowRoleModal(false)}>Tutup</button>
                                    <button className="d5-btn neon" disabled={busy === 'role'} onClick={submitRole}>
                                        {busy === 'role' ? 'Menyimpan…' : editRole ? 'Simpan' : 'Tambah peran'}
                                    </button>
                                </div>
                            </div>
                        </Popup>
                    )}
                </>
            )}

            {view === 'audit' && (
                <>
                    {admin && (
                        <div className="activity-cards">
                            {admin.activity.map(p => (
                                <button key={p.actor} className={'activity-card' + (fActor === p.actor ? ' on' : '')}
                                    onClick={() => setFActor(fActor === p.actor ? '' : p.actor)}>
                                    <span className="avatar">{p.name[0]}</span>
                                    <div>
                                        <b>{p.name}</b>
                                        <small>{p.count} perubahan · terakhir {new Date(p.lastAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
                                        <small>{actionNames[p.lastAction] || p.lastAction}</small>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}

                    <section className="card">
                        {!admin ? <p>Memuat…</p> : (() => {
                            const q = fQuery.trim().toLowerCase();
                            const rows = admin.audit.filter(a =>
                                (!fActor || a.actor === fActor) &&
                                (!fAction || a.action === fAction) &&
                                (!q || (a.label + ' ' + a.id + ' ' + a.actorName).toLowerCase().includes(q))
                            );

                            return (
                                <>
                                    <div className="audit-filters">
                                        <input placeholder="Cari nama donatur, ID, atau staf…" value={fQuery} onChange={e => setFQuery(e.target.value)} />
                                        <select value={fActor} onChange={e => setFActor(e.target.value)}>
                                            <option value="">Semua akun</option>
                                            {admin.activity.map(p => <option key={p.actor} value={p.actor}>{p.name}</option>)}
                                        </select>
                                        <select value={fAction} onChange={e => setFAction(e.target.value)}>
                                            <option value="">Semua aktivitas</option>
                                            {Object.entries(actionNames).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                        </select>
                                    </div>

                                    <div className="table-wrap">
                                        <table>
                                            <thead><tr><th>Waktu</th><th>Akun</th><th>Aktivitas</th><th>Data</th><th>Perubahan</th></tr></thead>
                                            <tbody>
                                                {rows.map((a, i) => (
                                                    <tr key={a.at + i}>
                                                        <td>{new Date(a.at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}</td>
                                                        <td><b>{a.actorName}</b></td>
                                                        <td>{actionNames[a.action] || a.action}</td>
                                                        <td>
                                                            {a.label || '-'}
                                                            {a.amountMinor !== null && <small> · {money(a.amountMinor)}{a.date ? ' · ' + a.date : ''}</small>}
                                                            <small><br />{a.id}</small>
                                                        </td>
                                                        <td>
                                                            {a.changes.length === 0 ? <small>-</small> : a.changes.map(c => (
                                                                <div key={c.field} className="change">
                                                                    <small>{fieldNames[c.field] || c.field}</small>
                                                                    <s>{showValue(c.field, c.before)}</s> → <b>{showValue(c.field, c.after)}</b>
                                                                </div>
                                                            ))}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                        {!rows.length && <p className="empty">Tidak ada aktivitas yang cocok.</p>}
                                    </div>
                                </>
                            );
                        })()}
                    </section>
                </>
            )}
        </>
    );
}
