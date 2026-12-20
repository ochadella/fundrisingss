'use client';

import { useMemo, useState } from 'react';

import type { Role, Workspace } from '../../lib/types';
import { api, compact, money } from '../../lib/format';
import Pagination from '../shared/Pagination';
import { Icon } from '../dashboard/Visuals';

type Props = {
    role: Role;
    name: string;
    isAdmin: boolean;
    data: Workspace;
    onRefresh: () => void | Promise<void>;
};

const DAY = 86400000;

const daysSince = (iso: string) =>
    iso ? Math.floor((Date.now() - new Date(iso).getTime()) / DAY) : Infinity;

// 0812-xxx / 812xxx / +62812xxx  ->  62812xxx (format wa.me)
export function waNumber(raw: string) {
    let d = (raw || '').replace(/\D/g, '');

    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('0')) d = '62' + d.slice(1);
    else if (d.startsWith('8')) d = '62' + d;

    return d.length >= 10 && d.startsWith('62') ? d : '';
}

const thanksPart = (last: string) =>
    last ? ` (terakhir pada ${new Date(last).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })})` : '';

export default function Followup({ role, name, isAdmin, data, onRefresh }: Props) {
    const [threshold, setThreshold] = useState(90);
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(0);
    const [notice, setNotice] = useState('');
    const [template, setTemplate] = useState(data.reminderTemplate || '');
    const [editing, setEditing] = useState(false);

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();

        return data.profiles
            .filter(p => !p.archivedAt && p.count > 0 && p.last)
            .map(p => ({ p, gone: daysSince(p.last), reminded: daysSince(p.lastReminderAt || '') }))
            .filter(r => r.gone >= threshold)
            .filter(r => !q || (r.p.name + ' ' + r.p.id).toLowerCase().includes(q))
            // Donatur yang nilainya besar dan paling lama menghilang didahulukan.
            .sort((a, b) => b.p.totalMinor - a.p.totalMinor);
    }, [data.profiles, threshold, query]);

    const noPhone = rows.filter(r => !waNumber(r.p.phone)).length;
    const pending = rows.filter(r => r.reminded > 14).length;
    const atRisk = rows.reduce((sum, r) => sum + r.p.totalMinor, 0);
    const pageRows = rows.slice(page * 10, page * 10 + 10);

    const message = (p: { name: string; last: string }) =>
        (template || '')
            .replaceAll('{nama}', p.name)
            .replaceAll('{terakhir}', thanksPart(p.last))
            .replaceAll('{pengirim}', name);

    async function send(p: { id: string; name: string; phone: string; last: string }) {
        const number = waNumber(p.phone);

        if (!number) return;

        // Buka WhatsApp dengan pesan sudah terisi; staf tinggal menekan kirim.
        window.open(`https://wa.me/${number}?text=${encodeURIComponent(message(p))}`, '_blank', 'noopener');

        try {
            await api(`profiles/${encodeURIComponent(p.id)}/reminder`, 'POST');
            setNotice(`Pengingat untuk ${p.name} dicatat.`);
            await onRefresh();
        } catch (err) {
            setNotice((err as Error).message);
        }
    }

    async function saveTemplate() {
        try {
            await api('settings', 'PATCH', { reminderTemplate: template });
            setEditing(false);
            setNotice('Template pesan disimpan.');
            await onRefresh();
        } catch (err) {
            setNotice((err as Error).message);
        }
    }

    return (
        <>
            <div className="page-head">
                <div>
                    <div className="eyebrow">{role === 'riani' ? 'Individual Fundraising' : 'Corporate Fundraising'}</div>
                    <h1>Follow-up donatur</h1>
                    <p>Donatur yang lama tidak berdonasi. Satu klik membuka WhatsApp dengan pesan sopan yang sudah terisi.</p>
                </div>

                <div className="btn-row">
                    {isAdmin && (
                        <button className="secondary" onClick={() => setEditing(!editing)}>Atur template pesan</button>
                    )}
                </div>
            </div>

            {notice && <p className="success-message" role="status">{notice}</p>}

            {(() => {
                const gones = rows.map(r => r.gone);
                const lo = Math.min(...gones, 0);
                const hi = Math.max(...gones, 1);
                const bins = Array.from({ length: 7 }, () => 0);

                for (const g of gones) {
                    bins[Math.min(6, Math.floor((g - lo) / Math.max(1, hi - lo + 1) * 7))]++;
                }

                const peak = Math.max(1, ...bins);
                const reminded = Math.max(0, rows.length - pending);
                const share = rows.length ? reminded / rows.length * 100 : 0;

                return (
                    <div className="fu-stats">
                        <section className="fu-stat">
                            <div className="fu-stat-head">
                                <strong>{rows.length.toLocaleString('id-ID')}</strong>
                                <i><Icon name="clock" size={20} /></i>
                            </div>

                            <span className="fu-stat-label">Perlu di-follow-up</span>

                            <div className="fu-bars" aria-hidden="true">
                                {bins.map((n, i) => (
                                    <b key={i} style={{ height: 14 + n / peak * 44 + 'px', animationDelay: i * 50 + 'ms' }} />
                                ))}
                            </div>

                            <small>Tidak donasi ≥ {threshold} hari</small>
                        </section>

                        <section className="fu-stat">
                            <div className="fu-stat-head">
                                <strong className="money">Rp{compact(atRisk)}</strong>
                                <i><Icon name="coin" size={20} /></i>
                            </div>

                            <span className="fu-stat-label">Total donasi mereka</span>

                            <small className="fu-up">Nilai donasi yang pernah mereka berikan, layak dijaga</small>
                        </section>

                        <section className="fu-stat gold">
                            <div className="fu-stat-head">
                                <strong>{pending.toLocaleString('id-ID')}</strong>
                                <i><Icon name="bell" size={20} /></i>
                            </div>

                            <span className="fu-stat-label">Belum diingatkan</span>

                            <div className="fu-progress"><span style={{ width: share + '%' }} /></div>

                            <small>{reminded.toLocaleString('id-ID')} sudah diingatkan · {pending.toLocaleString('id-ID')} belum</small>
                        </section>

                        <section className="fu-stat blue">
                            <div className="fu-stat-head">
                                <strong>{noPhone.toLocaleString('id-ID')}</strong>
                                <i><Icon name="users" size={20} /></i>
                            </div>

                            <span className="fu-stat-label">Tanpa nomor WA</span>

                            <small>Lengkapi nomor di halaman donatur agar bisa dikirimi pesan</small>
                        </section>
                    </div>
                );
            })()}

            {editing && (
                <section className="card">
                    <h2>Template pesan</h2>
                    <p>Gunakan {'{nama}'}, {'{terakhir}'}, dan {'{pengirim}'}. Isi pesan ini dipakai semua staf.</p>
                    <textarea className="fu-template" rows={9} value={template} onChange={e => setTemplate(e.target.value)} />
                    <div className="btn-row">
                        <button className="primary" onClick={saveTemplate}>Simpan template</button>
                        <button className="secondary" onClick={() => { setTemplate(data.reminderTemplate || ''); setEditing(false); }}>Batal</button>
                    </div>
                </section>
            )}

            <section className="card">
                <div className="audit-filters">
                    <input placeholder="Cari nama donatur atau ID…" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} />

                    <select value={threshold} onChange={e => { setThreshold(Number(e.target.value)); setPage(0); }}>
                        {[30, 60, 90, 180, 365].map(d => <option key={d} value={d}>Tidak donasi ≥ {d} hari</option>)}
                    </select>
                </div>

                <div className="table-wrap">
                    <table>
                        <thead>
                            <tr><th>Donatur</th><th>Donasi terakhir</th><th>Total / frekuensi</th><th>Pengingat terakhir</th><th>Aksi</th></tr>
                        </thead>

                        <tbody>
                            {pageRows.map(({ p, gone, reminded }) => (
                                <tr key={p.id}>
                                    <td><b>{p.name}</b><br /><small>{p.sourceId || 'ID belum tersedia'}</small></td>
                                    <td>{p.last}<br /><small>{gone} hari lalu</small></td>
                                    <td>{money(p.totalMinor)}<br /><small>{p.count}× donasi</small></td>
                                    <td>
                                        {p.lastReminderAt
                                            ? <span className="tag">{reminded === 0 ? 'Hari ini' : reminded + ' hari lalu'}</span>
                                            : <small>Belum pernah</small>}
                                    </td>
                                    <td>
                                        {waNumber(p.phone) ? (
                                            <button className="wa-btn" onClick={() => send(p)}>
                                                <Icon name="bell" size={15} /> Kirim pengingat
                                            </button>
                                        ) : (
                                            <small>Belum ada nomor WA yang valid</small>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {!rows.length && <p className="empty">Tidak ada donatur yang perlu di-follow-up pada batas ini.</p>}
                </div>

                <Pagination page={page} total={rows.length} size={10} onPage={setPage} />
            </section>
        </>
    );
}
