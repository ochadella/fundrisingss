'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import type { DashboardData, Workspace } from '../../lib/types';

import {
    api,
    compact,
    downloadFile,
    labels,
    money,
    months,
    exportCsv
} from '../../lib/format';

import DonorAnalytics from './DonorAnalytics';
import { AreaSpark, CountUp, DonutChart, FolderCards, Gauge, Icon } from './Visuals';
import styles from './Dashboard.module.css';

const fullMonths = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember'
];

const count = (value: number) =>
    value.toLocaleString('id-ID');

const colors = [
    '#2D3979',
    '#4DB2E6',
    '#FCD100',
    '#227BA6',
    '#A8DFF3',
    '#B8C6D2'
];

type Props = {
    name: string;
    role: 'riani' | 'galis' | 'admin';
    data: DashboardData;
    workspace: Workspace;
    month: string;
    onMonth: (month: string) => void;
    onRefresh: () => void;
};

export default function Overview({
    name,
    role,
    data,
    workspace,
    month,
    onMonth,
    onRefresh
}: Props) {
    const [openFolder, setOpenFolder] = useState<string | null>(null);
    const [folderData, setFolderData] = useState<{ id: string; date: string; name: string; fund: string; amountMinor: number }[] | null>(null);
    const [folderError, setFolderError] = useState('');

    useEffect(() => {
        if (!openFolder) return;

        let alive = true;

        setFolderData(null);
        setFolderError('');

        api<{ rows: { id: string; date: string; name: string; fund: string; amountMinor: number }[] }>(
            `folder/${openFolder}?month=${data.selectedMonth}`
        )
            .then(r => { if (alive) setFolderData(r.rows); })
            .catch(e => { if (alive) setFolderError((e as Error).message); });

        return () => { alive = false; };
    }, [openFolder, data.selectedMonth]);

    const hour = Number(
        new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(new Date())
    ) % 24;

    const greeting =
        hour < 11 ? 'Selamat pagi'
            : hour < 15 ? 'Selamat siang'
                : hour < 18 ? 'Selamat sore'
                    : 'Selamat malam';

    const period = data.selectedMonth === 'all'
        ? 'Semua bulan'
        : fullMonths[Number(data.selectedMonth) - 1];

    const maxMonth = Math.max(
        1,
        ...data.months.map(m => m.amountMinor)
    );

    // Panjang bar = porsi dari total donasi, bukan relatif ke nomor 1, supaya tidak ada bar yang "penuh".
    const shareOf = (amount: number) => data.totalMinor ? amount / data.totalMinor * 100 : 0;

    const cards: [string, number, (n: number) => string, string][] = [
        [
            'Total donasi',
            data.totalMinor,
            money,
            'Nominal lolos cleaning awal'
        ],
        [
            'Total donatur',
            data.totalDonors,
            count,
            'Profil dalam database yang telah diimpor'
        ],
        [
            'Donatur aktif',
            data.activeDonors,
            count,
            'Donatur bertransaksi pada periode terpilih'
        ],
        [
            'Jumlah transaksi',
            data.transactionCount,
            count,
            'Transaksi lolos cleaning awal'
        ]
    ];

    const categorized = data.categories.filter(
        c => c.category !== 'unassigned'
    );

    const fundraisingTotal = categorized.reduce(
        (sum, c) => sum + c.amountMinor,
        0
    );

    const percentage = (amount: number) =>
        fundraisingTotal
            ? amount / fundraisingTotal * 100
            : 0;

    let cursor = 0;

    const gradient = categorized.map((c, i) => {
        const start = cursor;

        cursor += percentage(c.amountMinor);

        return `${colors[i]} ${start}% ${cursor}%`;
    }).join(', ');

    const exportReport = () =>
        exportCsv(
            `pelaporan-${data.year}-${data.selectedMonth}.csv`,
            [
                ['Periode', period + ' ' + data.year],
                ['Total donasi (rupiah)', data.totalMinor / 100],
                ['Total donatur', data.totalDonors],
                ['Donatur aktif', data.activeDonors],
                ['Jumlah transaksi', data.transactionCount],
                ['Baris perlu review', data.reviewCount],
                [],
                ['Bulan', 'Total donasi (rupiah)'],

                ...data.months.map((m, i) => [
                    fullMonths[i],
                    m.amountMinor / 100
                ]),

                [],
                ['10 donatur terbesar (anonim)', 'Nominal (rupiah)', 'Transaksi'],

                ...data.topDonors.map(d => [
                    d.label,
                    d.amountMinor / 100,
                    d.count
                ]),

                [],
                ['Kategori fundraising', 'Nominal (rupiah)', 'Transaksi'],

                ...data.categories.map(c => [
                    labels[c.category],
                    c.amountMinor / 100,
                    c.count
                ]),

                [],
                ['Rincian holding', 'Nominal (rupiah)', 'Transaksi'],

                ...data.holding.map(h => [
                    h.code,
                    h.amountMinor / 100,
                    h.count
                ])
            ]
        );

    const nonZero = data.months
        .map((m, i) => ({ i, v: m.amountMinor }))
        .filter(m => m.v > 0);

    const latest = nonZero[nonZero.length - 1];
    const before = nonZero[nonZero.length - 2];

    const delta = data.selectedMonth === 'all' && latest && before && before.v > 0 && latest.i - before.i === 1
        ? (latest.v - before.v) / before.v * 100
        : null;

    const best = nonZero.reduce<{ i: number; v: number } | null>(
        (b, m) => (!b || m.v > b.v ? m : b),
        null
    );

    const topCategory = [...categorized].sort((a, b) => b.amountMinor - a.amountMinor)[0];

    const activeShare = data.totalDonors
        ? data.activeDonors / data.totalDonors * 100
        : 0;

    const average = data.transactionCount
        ? data.totalMinor / data.transactionCount
        : 0;

    const who = name;

    const today = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date());

    return (
        <div className="d5 rise-children">
            <header className="d5-hero">
                <div>
                    <span className="d5-eyebrow">{today}{data.selectedMonth !== 'all' && <> · {period}</>}</span>
                    <h1>{greeting}, <em>{who}</em></h1>
                    <p>
                        {count(data.transactionCount)} transaksi dari {count(data.activeDonors)} donatur aktif
                        {data.reviewCount > 0 && <> · <b>{count(data.reviewCount)} baris</b> menunggu review</>}
                    </p>
                </div>

                <div className="d5-hero-tools">
                    <label className="d5-select">
                        <select value={data.year} aria-label="Pilih tahun" disabled>
                            <option value="2026">2026</option>
                        </select>
                    </label>

                    <label className="d5-select">
                        <select value={month} aria-label="Pilih bulan" onChange={e => onMonth(e.target.value)}>
                            <option value="all">Semua bulan</option>
                            {fullMonths.map((name, i) => (
                                <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>
                            ))}
                        </select>
                    </label>

                    <button className="d5-btn ghost" onClick={onRefresh}>
                        <Icon name="refresh" size={16} /> Refresh
                    </button>

                    <button className="d5-btn neon" onClick={exportReport}>
                        <Icon name="download" size={16} /> Ekspor CSV
                    </button>
                </div>
            </header>

            <div className="d5-kpis">
                <section className="d5-kpi feature">
                    <div className="d5-kpi-top">
                        <i><Icon name="coin" /></i>
                        <span>Total donasi</span>
                        {delta !== null && (
                            <b className={'d5-chip ' + (delta >= 0 ? 'up' : 'down')}>
                                {delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(0)}% vs {months[before.i]}
                            </b>
                        )}
                    </div>

                    <strong><CountUp value={data.totalMinor} format={money} /></strong>

                    <div className="d5-kpi-foot">
                        <small>Nominal lolos cleaning awal</small>
                        <AreaSpark id="spk-total" values={data.months.map(m => m.amountMinor)} />
                    </div>
                </section>

                <section className="d5-kpi">
                    <div className="d5-kpi-top">
                        <i><Icon name="users" /></i>
                        <span>Total donatur</span>
                    </div>

                    <strong><CountUp value={data.totalDonors} format={count} /></strong>

                    <div className="d5-kpi-foot">
                        <div className="d5-dots" aria-hidden="true">
                            {Array.from({ length: 40 }, (_, i) => (
                                <i
                                    key={i}
                                    className={i < Math.round(activeShare / 100 * 40) ? 'on' : ''}
                                    style={{ animationDelay: i * 18 + 'ms' }}
                                />
                            ))}
                        </div>

                        <small>
                            <b>{count(data.activeDonors)}</b> aktif ·{' '}
                            {count(Math.max(0, data.totalDonors - data.activeDonors))} belum bertransaksi
                        </small>
                    </div>
                </section>

                <section className="d5-kpi">
                    <div className="d5-kpi-top">
                        <i><Icon name="pulse" /></i>
                        <span>Donatur aktif</span>
                        <b className="d5-chip">{activeShare.toFixed(0)}%</b>
                    </div>

                    <strong><CountUp value={data.activeDonors} format={count} /></strong>

                    <div className="d5-kpi-foot">
                        <div className="d5-meter"><span style={{ width: activeShare + '%' }} /></div>
                        <small>dari total donatur bertransaksi</small>
                    </div>
                </section>

                <section className="d5-kpi">
                    <div className="d5-kpi-top">
                        <i><Icon name="receipt" /></i>
                        <span>Jumlah transaksi</span>
                    </div>

                    <strong><CountUp value={data.transactionCount} format={count} /></strong>

                    <div className="d5-kpi-foot">
                        <div className="d5-stackbar" aria-hidden="true">
                            {categorized.map((c, i) => (
                                <span
                                    key={c.category}
                                    title={labels[c.category] + ': ' + count(c.count)}
                                    style={{ flex: Math.max(c.count, 0.0001), background: colors[i] }}
                                />
                            ))}
                        </div>

                        <small>
                            Rata-rata <b>Rp{compact(average)}</b> · terbanyak{' '}
                            <b>{labels[[...categorized].sort((a, b) => b.count - a.count)[0]?.category] ?? '-'}</b>
                        </small>
                    </div>
                </section>
            </div>

            <div className="d5-row wide">
                <section className="d5-card">
                    <div className="d5-card-head">
                        <div>
                            <h2>Donasi per bulan</h2>
                            <p>Januari – Desember {data.year}</p>
                        </div>

                        {best && (
                            <span className="d5-pill neon">
                                <Icon name="star" size={14} /> Tertinggi {months[best.i]} · Rp{compact(best.v)}
                            </span>
                        )}
                    </div>

                    <div
                        className="d5-bars"
                        role="img"
                        aria-label={
                            'Donasi per bulan: ' +
                            data.months.map((m, i) => fullMonths[i] + ' ' + money(m.amountMinor)).join('; ')
                        }
                    >
                        <div className="d5-grid-lines">
                            {[1, 0.75, 0.5, 0.25, 0].map(v => (
                                <span key={v}><small>{compact(maxMonth * v)}</small></span>
                            ))}
                        </div>

                        <div className="d5-cols">
                            {data.months.map((m, i) => {
                                const on = data.selectedMonth === 'all' || data.selectedMonth === m.month;

                                return (
                                    <div className={'d5-col' + (best && best.i === i ? ' best' : '')} key={m.month}>
                                        <div className="d5-col-track">
                                            <div
                                                className="d5-col-bar"
                                                style={{
                                                    height: Math.max(m.amountMinor ? 3 : 0, m.amountMinor / maxMonth * 100) + '%',
                                                    opacity: on ? 1 : 0.35,
                                                    animationDelay: i * 40 + 'ms'
                                                }}
                                            >
                                                <em>{fullMonths[i]}<br />{money(m.amountMinor)}</em>
                                            </div>
                                        </div>

                                        <small>{months[i]}</small>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>

                <div className="d5-stack">
                    <section className="d5-card hl">
                        <div className="d5-quality">
                            <Gauge
                                value={data.rawCount ? data.includedCount / data.rawCount * 100 : 0}
                                label="Baris lolos cleaning"
                            />

                            <div>
                                <h2>Kualitas data</h2>
                                <p>
                                    {count(data.includedCount)} dari {count(data.rawCount)} baris sudah masuk total.
                                </p>
                            </div>
                        </div>
                    </section>

                    <section className="d5-card">
                        <h2>Sorotan</h2>

                        <ul className="d5-highlights">
                            {best && (
                                <li>
                                    <i className="sky"><Icon name="star" size={16} /></i>
                                    <span>Bulan terbaik <b>{fullMonths[best.i]}</b> dengan Rp{compact(best.v)}</span>
                                </li>
                            )}

                            {topCategory && (
                                <li>
                                    <i className="navy"><Icon name="folder" size={16} /></i>
                                    <span>Kategori terbesar <b>{labels[topCategory.category]}</b> ({percentage(topCategory.amountMinor).toFixed(0)}%)</span>
                                </li>
                            )}

                            <li>
                                <i className={data.reviewCount ? 'gold' : 'sky'}>
                                    <Icon name={data.reviewCount ? 'clock' : 'check'} size={16} />
                                </i>
                                <span>
                                    {data.reviewCount
                                        ? <><b>{count(data.reviewCount)} baris</b> masih menunggu review Finance</>
                                        : 'Semua baris sudah direview'}
                                </span>
                            </li>
                        </ul>
                    </section>
                </div>
            </div>

            <div className="d5-row">
                <section className="d5-card">
                    <div className="d5-card-head d5-top-head">
                        <div>
                            <h2 className="d5-big-title">{role === 'riani' ? 'Top 10 donatur' : role === 'galis' ? 'Top 10 mitra' : 'Top 10 donatur & mitra'}</h2>
                            <p>{period} {data.year} · {role === 'admin' ? 'seluruh akun' : 'hanya milik akun Anda'}</p>
                        </div>

                        <span className="d5-pill neon">
                            Rp{compact(data.topDonors.reduce((s, d) => s + d.amountMinor, 0))}
                        </span>
                    </div>

                    {data.topDonors.length === 0 && <p>Belum ada donasi dalam periode ini.</p>}

                    <ol className="d5-rank">
                        {data.topDonors.map((d, i) => (
                            <li key={d.label + i} className={i === 0 ? 'first' : ''} title={money(d.amountMinor)}>
                                <b>{i + 1}</b>

                                <div>
                                    <span>{d.label}</span>
                                    <div className="d5-rank-track">
                                        <i style={{ width: Math.max(2, shareOf(d.amountMinor)) + '%', animationDelay: i * 50 + 'ms' }} />
                                    </div>
                                </div>

                                <strong>Rp{compact(d.amountMinor)}<small>{shareOf(d.amountMinor).toFixed(1).replace('.', ',')}% dari total</small></strong>
                            </li>
                        ))}
                    </ol>
                </section>

                <section className="d5-card">
                    <div className="d5-card-head">
                        <div>
                            <h2>Komposisi kategori</h2>
                            <p>Arahkan kursor ke donut atau legenda</p>
                        </div>
                    </div>

                    <div className="d5-cat">
                        <DonutChart
                            centerLabel="Total fundraising"
                            centerValue={'Rp' + compact(fundraisingTotal)}
                            items={categorized.map((c, i) => ({
                                key: c.category,
                                label: labels[c.category],
                                value: c.amountMinor,
                                color: colors[i]
                            }))}
                        />

                        <ul className="d5-legend">
                            {categorized.map((c, i) => (
                                <li key={c.category}>
                                    <i style={{ background: colors[i] }} />
                                    <span>{labels[c.category]}</span>
                                    <strong>{percentage(c.amountMinor).toFixed(1)}%</strong>
                                    <small>Rp{compact(c.amountMinor)}</small>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <details className="d5-details">
                        <summary>Lihat tabel lengkap</summary>

                        <div className="table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Kategori</th>
                                        <th className={styles.numeric}>Nominal</th>
                                        <th className={styles.numeric}>%</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {categorized.map(c => (
                                        <tr key={c.category}>
                                            <td>{labels[c.category]}</td>
                                            <td className={styles.numeric}>{money(c.amountMinor)}</td>
                                            <td className={styles.numeric}>{percentage(c.amountMinor).toFixed(1)}%</td>
                                        </tr>
                                    ))}
                                </tbody>

                                <tfoot>
                                    <tr>
                                        <th>Total fundraising</th>
                                        <th className={styles.numeric}>{money(fundraisingTotal)}</th>
                                        <th className={styles.numeric}>{fundraisingTotal ? '100%' : '0%'}</th>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </details>
                </section>
            </div>

            <section className="d5-card">
                <div className="d5-card-head">
                    <div>
                        <h2>Folder kategori</h2>
                        <p>Angka mengikuti bulan yang dipilih</p>
                    </div>
                </div>

                <FolderCards
                    onOpen={setOpenFolder}
                    items={categorized.map((c, i) => ({
                        key: c.category,
                        label: labels[c.category],
                        count: c.count,
                        total: 'Rp' + compact(c.amountMinor),
                        color: colors[i]
                    }))}
                />
            </section>

            <div className="d5-row">
                <DonorAnalytics workspace={workspace} />

                <section className="d5-card">
                    <div className="d5-card-head">
                        <div>
                            <h2>Rincian holding</h2>
                            <p>Penerimaan aktual per holding</p>
                        </div>
                    </div>

                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Holding</th>
                                    <th className={styles.numeric}>Nominal</th>
                                </tr>
                            </thead>

                            <tbody>
                                {data.holding.map(h => (
                                    <tr key={h.code}>
                                        <td>{h.code}</td>
                                        <td className={styles.numeric}>{money(h.amountMinor)}</td>
                                    </tr>
                                ))}
                            </tbody>

                            <tfoot>
                                <tr>
                                    <th>Total holding</th>
                                    <th className={styles.numeric}>
                                        {money(data.holding.reduce((sum, h) => sum + h.amountMinor, 0))}
                                    </th>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </section>
            </div>

            {openFolder && (() => {
                const rows = folderData || [];
                const folder = categorized.find(c => c.category === openFolder);
                const sum = rows.reduce((s, t) => s + t.amountMinor, 0);
                const file = (format: 'xlsx' | 'csv') =>
                    downloadFile(`folder/${openFolder}/export?month=${data.selectedMonth}&format=${format}`)
                        .catch(e => setFolderError((e as Error).message));

                return createPortal(
                    <div className="folder-modal" role="dialog" aria-modal="true" onClick={() => setOpenFolder(null)}>
                        <div className="folder-sheet" onClick={e => e.stopPropagation()}>
                            <div className="d5-card-head">
                                <div>
                                    <h2 className="d5-big-title">{labels[openFolder as keyof typeof labels]}</h2>
                                    <p>{period} {data.year} · {folder ? count(folder.count) : 0} transaksi · Rp{compact(folder?.amountMinor || 0)} · hanya pratinjau, tidak bisa diedit dari sini</p>
                                </div>

                                <div className="d5-hero-tools">
                                    <button className="d5-btn ghost" onClick={() => file('csv')}>
                                        <Icon name="download" size={16} /> CSV
                                    </button>

                                    <button className="d5-btn neon" onClick={() => file('xlsx')}>
                                        <Icon name="download" size={16} /> Excel
                                    </button>

                                    <button className="d5-btn ghost" onClick={() => setOpenFolder(null)}>Tutup</button>
                                </div>
                            </div>

                            {folderError && <p className="error">{folderError}</p>}

                            {!folderData && !folderError && <p className="empty">Memuat rincian…</p>}

                            {folderData && rows.length === 0 && <p className="empty">Belum ada transaksi pada periode ini.</p>}

                            {rows.length > 0 && (
                                <div className="table-wrap folder-table">
                                    <table>
                                        <thead>
                                            <tr><th>Tanggal</th><th>Nama</th><th>Akad</th><th className={styles.numeric}>Nominal</th></tr>
                                        </thead>
                                        <tbody>
                                            {rows.map(t => (
                                                <tr key={t.id}>
                                                    <td>{t.date}</td>
                                                    <td>{t.name || '-'}</td>
                                                    <td>{t.fund || '-'}</td>
                                                    <td className={styles.numeric}>{money(t.amountMinor)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot>
                                            <tr><th colSpan={3}>Total ({count(rows.length)} baris)</th><th className={styles.numeric}>{money(sum)}</th></tr>
                                        </tfoot>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>,
                    document.body
                );
            })()}
        </div>
    );
}
