'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { api, money } from '../../lib/format';
import Modal from '../shared/Modal';
import Pagination from '../shared/Pagination';

type Donor = {
    id: string;
    sourceId: string;
    name: string;
    owner: 'riani' | 'galis';
    kind: 'personal' | 'perusahaan';
    phone: string;
    address: string;
    interest: string;
    relationship: string;
    count: number;
    last: string;
    totalMinor: number;
    funds: string[];
};

const PersonIcon = ({ size }: { size: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="4.2" fill="currentColor" />
        <path d="M4 21c0-4.6 3.6-7.4 8-7.4s8 2.8 8 7.4z" fill="currentColor" />
    </svg>
);

const PeopleIcon = ({ size }: { size: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="9" cy="8" r="3.6" fill="currentColor" />
        <path d="M2 20c0-4 3.1-6.4 7-6.4s7 2.4 7 6.4z" fill="currentColor" />
        <circle cx="17.2" cy="9" r="2.8" fill="currentColor" opacity=".7" />
        <path d="M17.6 14c3 .2 5.4 2 5.4 5.2h-4.6c0-2-.4-3.7-.8-5.2z" fill="currentColor" opacity=".7" />
    </svg>
);

const BuildingIcon = ({ size }: { size: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 21V4.5A1.5 1.5 0 0 1 6.5 3h8A1.5 1.5 0 0 1 16 4.5V21h3v-8.5a1 1 0 0 0-1-1h-2V21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M3 21h18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <g fill="currentColor">
            <rect x="8" y="6.5" width="2" height="2" rx=".4" />
            <rect x="11.4" y="6.5" width="2" height="2" rx=".4" />
            <rect x="8" y="10.5" width="2" height="2" rx=".4" />
            <rect x="11.4" y="10.5" width="2" height="2" rx=".4" />
            <rect x="8" y="14.5" width="2" height="2" rx=".4" />
            <rect x="11.4" y="14.5" width="2" height="2" rx=".4" />
        </g>
    </svg>
);

function DonorStats({ total, personal, corporate }: { total: number; personal: number; corporate: number }) {
    const share = total ? (personal / total) * 100 : 0;

    return (
        <div className="dk-row">
            <section className="dk-card dk-total">
                <span className="dk-circle"><PeopleIcon size={40} /></span>

                <div className="dk-label">Total donatur</div>
                <div className="dk-num">{total}</div>

                <div className="dk-stack" aria-hidden="true">
                    <i style={{ width: share + '%' }} />
                    <i style={{ width: (100 - share) + '%' }} />
                </div>

                <div className="dk-legend">
                    <span><b className="a" />Personal {personal}</span>
                    <span><b className="b" />Perusahaan {corporate}</span>
                </div>
            </section>

            <section className="dk-card dk-personal">
                <div className="dk-label">Donatur personal</div>
                <div className="dk-num">{personal}</div>
                <span className="dk-wm"><PersonIcon size={170} /></span>
                <span className="dk-pill">Tim Individual</span>
            </section>

            <section className="dk-card dk-corp">
                <div className="dk-label">Donatur perusahaan</div>
                <div className="dk-num">{corporate}</div>
                <span className="dk-wm"><BuildingIcon size={170} /></span>
                <span className="dk-pill">Tim Corporate</span>
            </section>
        </div>
    );
}

const holder = (kind: Donor['kind']) =>
    kind === 'perusahaan' ? 'Corporate' : 'Individual';

export default function Donors({ onChanged }: { onChanged?: () => void | Promise<void> }) {
    const [rows, setRows] = useState<Donor[] | null>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [query, setQuery] = useState('');
    const [kind, setKind] = useState('all');
    const [page, setPage] = useState(0);
    const [adding, setAdding] = useState(false);
    const [moving, setMoving] = useState<Donor | null>(null);

    const load = async () => {
        try {
            const data = await api<{ profiles: Donor[] }>('donors');
            setRows(data.profiles);
            setError('');
        } catch (err) {
            setError((err as Error).message);
        }
    };

    useEffect(() => {
        void load();
    }, []);

    const filtered = (rows || []).filter(d =>
        (kind === 'all' || d.kind === kind) &&
        [d.name, d.sourceId, d.interest, ...d.funds]
            .join(' ')
            .toLowerCase()
            .includes(query.trim().toLowerCase())
    );

    const current = Math.min(page, Math.max(0, Math.ceil(filtered.length / 20) - 1));
    const count = (k: Donor['kind']) => (rows || []).filter(d => d.kind === k).length;

    return (
        <>
            <div className="page-head">
                <div>
                    <div className="eyebrow">Workspace bersama</div>
                    <h1>Donatur</h1>
                    <p>Semua donatur personal dan perusahaan dalam satu daftar. Donatur baru otomatis masuk ke daftar pemegangnya.</p>
                </div>

                <div className="actions">
                    <button type="button" className="primary" onClick={() => { setNotice(''); setAdding(true); }}>
                        + Tambah donatur
                    </button>
                </div>
            </div>

            {notice && <p className="success-message" role="status">{notice}</p>}
            {error && <p className="error" role="alert">{error}</p>}

            <DonorStats
                total={(rows || []).length}
                personal={count('personal')}
                corporate={count('perusahaan')}
            />

            <section className="card">
                <h2>Database donatur</h2>
                <p>Untuk mengubah detail donatur, buka halaman Donatur personal atau Donatur perusahaan.</p>

                <div className="filters">
                    <input
                        placeholder="Cari nama / ID / minat…"
                        value={query}
                        onChange={e => { setQuery(e.target.value); setPage(0); }}
                    />

                    <select value={kind} onChange={e => { setKind(e.target.value); setPage(0); }}>
                        <option value="all">Semua jenis</option>
                        <option value="personal">Personal</option>
                        <option value="perusahaan">Perusahaan</option>
                    </select>
                </div>

                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Nama / ID sumber</th>
                                <th>Jenis</th>
                                <th>Tim</th>
                                <th>Minat / akad</th>
                                <th>Frekuensi</th>
                                <th>Terakhir</th>
                                <th>Nominal</th>
                                <th>Aksi</th>
                            </tr>
                        </thead>

                        <tbody>
                            {filtered.slice(current * 20, current * 20 + 20).map(d => (
                                <tr key={d.id}>
                                    <td>
                                        <b>{d.name}</b>
                                        <small>{d.sourceId || 'ID belum tersedia'}</small>
                                    </td>
                                    <td>{d.kind === 'personal' ? 'Personal' : 'Perusahaan'}</td>
                                    <td>{holder(d.kind)}</td>
                                    <td>{d.interest || d.funds.slice(0, 2).join(', ') || '-'}</td>
                                    <td>{d.count}</td>
                                    <td>{d.last || '-'}</td>
                                    <td>{money(d.totalMinor)}</td>
                                    <td>
                                        <button type="button" className="secondary" onClick={() => { setNotice(''); setMoving(d); }}>
                                            Ubah jenis
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {rows && !filtered.length && <p className="empty">Tidak ada hasil.</p>}
                    {!rows && !error && <p className="empty">Memuat…</p>}
                </div>

                <Pagination page={current} total={filtered.length} size={20} onPage={setPage} />
            </section>

            {moving && (
                <MoveDonor
                    donor={moving}
                    onClose={() => setMoving(null)}
                    onSaved={async to => {
                        setNotice(moving.name + ' dipindah ke ' + (to === 'personal' ? 'Donatur personal (Individual).' : 'Donatur perusahaan (Corporate).'));
                        await load();
                        await onChanged?.();
                    }}
                />
            )}

            {adding && (
                <AddDonor
                    onClose={() => setAdding(false)}
                    onSaved={async to => {
                        setNotice('Donatur disimpan dan masuk ke daftar ' + (to === 'personal' ? 'Donatur personal (Individual).' : 'Donatur perusahaan (Corporate).'));
                        await load();
                        await onChanged?.();
                    }}
                />
            )}
        </>
    );
}

function AddDonor({
    onClose,
    onSaved
}: {
    onClose: () => void;
    onSaved: (kind: 'personal' | 'perusahaan') => void | Promise<void>;
}) {
    const [kind, setKind] = useState<'personal' | 'perusahaan'>('personal');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [address, setAddress] = useState('');
    const [interest, setInterest] = useState('');
    const [note, setNote] = useState('');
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
            await api('profiles', 'POST', { name, phone, address, interest, note, kind, relationship: 'Prospek' });
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
            pending.current = false;
            return;
        }

        onClose();
        void onSaved(kind);
    }

    return (
        <Modal
            title="Tambah donatur"
            description={
                kind === 'personal'
                    ? 'Akan masuk ke Donatur personal (Individual).'
                    : 'Akan masuk ke Donatur perusahaan (Corporate).'
            }
            busy={busy}
            onClose={onClose}
        >
            <form onSubmit={submit}>
                <label>
                    Jenis donatur

                    <select value={kind} onChange={e => setKind(e.target.value as 'personal' | 'perusahaan')}>
                        <option value="personal">Personal</option>
                        <option value="perusahaan">Perusahaan</option>
                    </select>
                </label>

                <label>
                    Nama

                    <input required value={name} onChange={e => setName(e.target.value)} />
                </label>

                <div className="form-grid">
                    <label>
                        WhatsApp / kontak

                        <input value={phone} onChange={e => setPhone(e.target.value)} />
                    </label>

                    <label>
                        Alamat

                        <input value={address} onChange={e => setAddress(e.target.value)} />
                    </label>

                    <label>
                        Minat / program

                        <input value={interest} onChange={e => setInterest(e.target.value)} />
                    </label>
                </div>

                <label>
                    Catatan

                    <textarea rows={3} value={note} onChange={e => setNote(e.target.value)} />
                </label>

                {error && <p className="error" role="alert">{error}</p>}

                <div className="modal-actions">
                    <button type="button" className="secondary" disabled={busy} onClick={onClose}>Batal</button>

                    <button type="submit" className="primary" disabled={busy}>
                        {busy ? 'Menyimpan…' : 'Simpan donatur'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function MoveDonor({
    donor,
    onClose,
    onSaved
}: {
    donor: Donor;
    onClose: () => void;
    onSaved: (kind: 'personal' | 'perusahaan') => void | Promise<void>;
}) {
    const [kind, setKind] = useState<'personal' | 'perusahaan'>(donor.kind);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (kind === donor.kind) {
            onClose();
            return;
        }

        setBusy(true);
        setError('');

        try {
            await api('profiles/' + encodeURIComponent(donor.id) + '/move', 'POST', { kind });
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
            return;
        }

        onClose();
        void onSaved(kind);
    }

    return (
        <Modal
            title="Ubah jenis donatur"
            description={donor.name + ' · ' + (donor.sourceId || 'ID belum tersedia')}
            busy={busy}
            onClose={onClose}
        >
            <form onSubmit={submit}>
                <label>
                    Jenis donatur

                    <select value={kind} onChange={e => setKind(e.target.value as 'personal' | 'perusahaan')}>
                        <option value="personal">Personal</option>
                        <option value="perusahaan">Perusahaan</option>
                    </select>
                </label>

                <p>Donatur dan seluruh riwayat transaksinya ikut pindah ke daftar {kind === 'personal' ? 'Donatur personal (Individual)' : 'Donatur perusahaan (Corporate)'}. Bisa diubah lagi kapan saja.</p>

                {error && <p className="error" role="alert">{error}</p>}

                <div className="modal-actions">
                    <button type="button" className="secondary" disabled={busy} onClick={onClose}>Batal</button>

                    <button type="submit" className="primary" disabled={busy}>
                        {busy ? 'Memindahkan…' : 'Simpan'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
