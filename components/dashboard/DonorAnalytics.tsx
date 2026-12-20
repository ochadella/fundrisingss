'use client';

import { useMemo, useState } from 'react';
import type { Workspace } from '../../lib/types';
import { money } from '../../lib/format';
import styles from './Dashboard.module.css';

const formatCount = (n: number) => n.toLocaleString('id-ID');
const jakartaToday = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const get = (name: string) => parts.find(p => p.type === name)?.value;
    return `${get('year')}-${get('month')}-${get('day')}`;
};

export default function DonorAnalytics({ workspace }: { workspace: Workspace }) {
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState('');
    const matches = useMemo(() => {
        const q = query.trim().toLocaleLowerCase('id-ID');
        if (!q) return [];
        return workspace.profiles.filter(p =>
            p.name.toLocaleLowerCase('id-ID').includes(q)
            || p.sourceId.toLocaleLowerCase('id-ID').includes(q)
            || p.id.toLocaleLowerCase('id-ID').includes(q)
        ).slice(0, 30);
    }, [workspace.profiles, query]);
    const donor = workspace.profiles.find(p => p.id === selectedId);
    const rows = donor ? workspace.transactions.filter(t =>
        t.profileId === donor.id && t.review === 'included' && t.date.startsWith('2026-')
    ).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)) : [];
    const total = rows.reduce((sum, row) => sum + (row.amountMinor || 0), 0);
    const last = rows[0];
    const today = jakartaToday();
    const monday = new Date(today + 'T00:00:00Z');
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const weekStart = monday.toISOString().slice(0, 10);
    const thisWeek = rows.filter(t => t.date >= weekStart && t.date <= today).length;
    const thisMonth = rows.filter(t => t.date.slice(0, 7) === today.slice(0, 7)).length;

    return <section className="card">
        <h2 className={styles.sectionTitle}>Donor analytics</h2>
        <p>Detail donatur sesuai hak akses akun. Riwayat menggunakan data 2026, bukan filter bulan rekap.</p>
        <label>Cari berdasarkan nama donatur atau No. ID
            <input value={query} placeholder="Masukkan nama atau ID donatur"
                onChange={e => { setQuery(e.target.value); setSelectedId(''); }} />
        </label>
        {query.trim() && matches.length === 0 && <p className={styles.notice}>Tidak ditemukan dalam akun ini.</p>}
        {matches.length > 0 && !donor && <div className={styles.searchResults}>
            {matches.map(p => <button className={styles.searchResult} key={p.id}
                onClick={() => setSelectedId(p.id)}>
                <strong>{p.name}</strong><small>{p.sourceId || 'ID: ' + p.id}</small>
            </button>)}
        </div>}
        {donor ? <div className={styles.donorDetails}>
            <h3>Hasil pencarian donatur</h3>
            <dl className={styles.details}>
                <dt>No. ID</dt><dd>{donor.sourceId || donor.id}</dd>
                <dt>Nama donatur</dt><dd>{donor.name}</dd>
                <dt>Alamat</dt><dd>{donor.address || '-'}</dd>
                <dt>WhatsApp</dt><dd>{donor.phone || '-'}</dd>
            </dl>
            <div className={styles.miniKpis}>
                <div><small>Total transaksi 2026</small><strong>{formatCount(rows.length)}</strong></div>
                <div><small>Total donasi 2026</small><strong>{money(total)}</strong></div>
            </div>
            <h3>Frekuensi transaksi</h3>
            <dl className={styles.details}>
                <dt>Pekan ini</dt><dd>{formatCount(thisWeek)}</dd>
                <dt>Bulan ini</dt><dd>{formatCount(thisMonth)}</dd>
                <dt>Tahun 2026</dt><dd>{formatCount(rows.length)}</dd>
                <dt>Tahun 2025</dt><dd>Belum diimpor</dd>
                <dt>Tahun 2024</dt><dd>Belum diimpor</dd>
            </dl>
            <h3>Nominal donasi</h3>
            <dl className={styles.details}>
                <dt>Tahun 2026</dt><dd>{money(total)}</dd>
                <dt>Tahun 2025</dt><dd>Belum diimpor</dd>
                <dt>Tahun 2024</dt><dd>Belum diimpor</dd>
                <dt>Total sejak 2024</dt><dd>Belum lengkap</dd>
            </dl>
            <h3>Riwayat donasi terakhir</h3>
            <dl className={styles.details}>
                <dt>Tanggal</dt><dd>{last?.date || '-'}</dd>
                <dt>Nominal</dt><dd>{last ? money(last.amountMinor) : '-'}</dd>
                <dt>Akad</dt><dd>{last?.fund || '-'}</dd>
                <dt>Bank transaksi</dt><dd>{last?.bank || '-'}</dd>
            </dl>
        </div> : <p className={styles.notice}>Pilih satu donatur untuk melihat profil dan riwayat donasinya.</p>}
    </section>;
}