'use client';

import { useEffect, useRef, useState } from 'react';

// Ilustrasi dan gauge kecil untuk dashboard (tanpa library).

export function FolderArt() {
    return (
        <svg className="folder-art" viewBox="0 0 300 190" aria-hidden="true">
            <defs>
                <linearGradient id="fa1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#7cc6ee" />
                    <stop offset="1" stopColor="#3f9bd8" />
                </linearGradient>
                <linearGradient id="fa2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#a8dcf5" />
                    <stop offset="1" stopColor="#5bb4e4" />
                </linearGradient>
                <linearGradient id="fa3" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#4a63b8" />
                    <stop offset="1" stopColor="#2d3979" />
                </linearGradient>
            </defs>

            <g transform="rotate(-7 80 100)">
                <path d="M22 52a10 10 0 0 1 10-10h38l12 12h60a10 10 0 0 1 10 10v82a10 10 0 0 1-10 10H32a10 10 0 0 1-10-10z" fill="url(#fa2)" />
                <rect x="34" y="66" width="104" height="14" rx="4" fill="#fff" opacity=".85" />
            </g>

            <g transform="rotate(6 220 90)">
                <path d="M158 40a10 10 0 0 1 10-10h40l12 12h50a10 10 0 0 1 10 10v84a10 10 0 0 1-10 10H168a10 10 0 0 1-10-10z" fill="url(#fa1)" />
                <rect x="172" y="58" width="108" height="14" rx="4" fill="#fff" opacity=".85" />
            </g>

            <path d="M78 84a10 10 0 0 1 10-10h38l12 12h60a10 10 0 0 1 10 10v70a10 10 0 0 1-10 10H88a10 10 0 0 1-10-10z" fill="url(#fa3)" />
            <rect x="92" y="100" width="118" height="12" rx="4" fill="#fff" opacity=".2" />

            <path
                d="M150 150c-12-8-20-14-20-23a10 10 0 0 1 20-3 10 10 0 0 1 20 3c0 9-8 15-20 23z"
                fill="#fcd100"
                transform="translate(0 -10) scale(1)"
            />
        </svg>
    );
}

export function Gauge({ value, label }: { value: number; label: string }) {
    const pct = Math.max(0, Math.min(100, value));

    return (
        <div
            className="gauge"
            role="img"
            aria-label={`${label}: ${pct.toFixed(1)}%`}
            style={{ ['--p' as string]: pct }}
        >
            <div className="gauge-inner">
                <strong>{pct.toFixed(1).replace('.', ',')}%</strong>
            </div>
        </div>
    );
}

// Angka naik halus dari nilai sebelumnya (seperti loader di portofolio).
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
    const [shown, setShown] = useState(0);
    const from = useRef(0);

    useEffect(() => {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const start = from.current;
        const t0 = performance.now();
        let raf = 0;

        const tick = (now: number) => {
            const k = reduce ? 1 : Math.min(1, (now - t0) / 800);
            const eased = 1 - Math.pow(1 - k, 3);
            const next = start + (value - start) * eased;

            from.current = next;
            setShown(next);

            if (k < 1) raf = requestAnimationFrame(tick);
        };

        raf = requestAnimationFrame(tick);

        return () => cancelAnimationFrame(raf);
    }, [value]);

    return <>{format(Math.round(shown))}</>;
}

type FolderItem = { key: string; label: string; count: number; total: string; color: string };

// Folder dengan "kertas" yang naik saat kursor diarahkan (meniru kartu folder di portofolio).
export function FolderCards({ items, onOpen }: { items: FolderItem[]; onOpen?: (key: string) => void }) {
    return (
        <div className="folders">
            {items.map(item => (
                <div
                    className="folder"
                    key={item.key}
                    tabIndex={0}
                    role={onOpen ? 'button' : undefined}
                    style={onOpen ? { cursor: 'pointer' } : undefined}
                    onClick={() => onOpen?.(item.key)}
                    onKeyDown={e => { if (onOpen && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(item.key); } }}
                >
                    <div className="folder-back" />

                    <div className="folder-papers" aria-hidden="true">
                        {[0, 1, 2].map(i => (
                            <i key={i} style={{ ['--c' as string]: item.color }}>
                                <b />
                                <u /><u /><u />
                            </i>
                        ))}
                    </div>

                    <div className="folder-front">
                        <strong>{item.count.toLocaleString('id-ID')}</strong>
                        <span>{item.label}</span>
                        <small>{item.total}</small>
                    </div>
                </div>
            ))}
        </div>
    );
}

// Kerangka loading berkilau, dipakai saat data belum siap.
export function Skeleton() {
    return (
        <div className="skeleton-page" aria-busy="true" aria-label="Memuat data">
            <div className="sk sk-hero" />
            <div className="sk-row">
                <div className="sk" /><div className="sk" /><div className="sk" /><div className="sk" />
            </div>
            <div className="sk sk-wide" />
        </div>
    );
}


// ---------- Widget dashboard v5 ----------

const ICONS: Record<string, string> = {
    coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v10m-3-7h4.5a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3H15',
    users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-6 8a6 6 0 0 1 12 0M17 11a2.5 2.5 0 1 0 0-5M16 14a5 5 0 0 1 5 5',
    pulse: 'M3 12h4l2-6 4 12 2-6h6',
    receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    bell: 'M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9zM10 19a2 2 0 0 0 4 0',
    refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
    download: 'M12 4v11m-4-4l4 4 4-4M5 20h14'
};

export function Icon({ name, size = 18 }: { name: keyof typeof ICONS | string; size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={ICONS[name] || ICONS.coin} />
        </svg>
    );
}

// Area chart mini yang tergambar halus.
export function AreaSpark({ values, id }: { values: number[]; id: string }) {
    const max = Math.max(1, ...values);
    const W = 160, H = 48, n = Math.max(1, values.length - 1);
    const pts = values.map((v, i) => [i * W / n, H - 4 - (v / max) * (H - 12)]);
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2;
        d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
    }
    const last = pts[pts.length - 1];

    return (
        <svg className="d5-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
                <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#FCD100" stopOpacity=".55" />
                    <stop offset="1" stopColor="#FCD100" stopOpacity="0" />
                </linearGradient>
            </defs>
            <path d={`${d} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
            <path d={d} className="d5-spark-line" pathLength={1} />
            <circle cx={last[0]} cy={last[1]} r="3.2" fill="#FCD100" stroke="#fff" strokeWidth="1.5" />
        </svg>
    );
}

// Donut SVG dengan segmen membulat dan sorotan saat hover.
export function DonutChart({ items, centerLabel, centerValue }: {
    items: { key: string; label: string; value: number; color: string }[];
    centerLabel: string;
    centerValue: string;
}) {
    const [hot, setHot] = useState<string | null>(null);
    const total = items.reduce((a, b) => a + b.value, 0);
    const R = 64, C = 2 * Math.PI * R, gap = 3;
    let acc = 0;
    const active = items.find(i => i.key === hot);

    return (
        <div className="d5-donut-wrap">
            <svg viewBox="0 0 160 160" className="d5-donut" role="img"
                aria-label={items.map(i => `${i.label} ${total ? (i.value / total * 100).toFixed(1) : 0}%`).join('; ')}>
                <circle cx="80" cy="80" r={R} fill="none" stroke="#eaf3f9" strokeWidth="18" />
                {total > 0 && items.map(i => {
                    const len = Math.max(0, i.value / total * C - gap);
                    const el = (
                        <circle key={i.key} cx="80" cy="80" r={R} fill="none" stroke={i.color}
                            strokeWidth={hot === i.key ? 24 : 18} strokeLinecap="round"
                            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc}
                            transform="rotate(-90 80 80)"
                            opacity={hot && hot !== i.key ? 0.35 : 1}
                            style={{ transition: 'all .25s ease', cursor: 'pointer' }}
                            onMouseEnter={() => setHot(i.key)} onMouseLeave={() => setHot(null)} />
                    );
                    acc += i.value / total * C;
                    return el;
                })}
            </svg>

            <div className="d5-donut-center">
                <small>{active ? active.label : centerLabel}</small>
                <strong>{active ? (total ? (active.value / total * 100).toFixed(1).replace('.', ',') + '%' : '0%') : centerValue}</strong>
            </div>
        </div>
    );
}
