'use client';

import type { ReactNode } from 'react';

type BtnProps = {
    label: string;
    onClick: () => void;
    tone?: 'danger';
    disabled?: boolean;
    children: ReactNode;
};

// Tombol ikon kecil untuk kolom Aksi. Nama tombol muncul saat kursor diarahkan.
export function ActBtn({ label, onClick, tone, disabled, children }: BtnProps) {
    return (
        <button
            type="button"
            className={'act-btn' + (tone ? ' ' + tone : '')}
            title={label}
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
        >
            {children}
        </button>
    );
}

const svg = {
    width: 17,
    height: 17,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true
};

export const EditIcon = () => (
    <svg {...svg}>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
);

export const TrashIcon = () => (
    <svg {...svg}>
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="M19 6l-1 14H6L5 6" />
        <path d="M10 11v5M14 11v5" />
    </svg>
);

export const KeyIcon = () => (
    <svg {...svg}>
        <circle cx="8" cy="15" r="4" />
        <path d="M10.8 12.2L20 3" />
        <path d="M16 7l3 3" />
    </svg>
);

export const ArchiveIcon = () => (
    <svg {...svg}>
        <rect x="3" y="4" width="18" height="4" rx="1" />
        <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
        <path d="M10 12h4" />
    </svg>
);

export const RestoreIcon = () => (
    <svg {...svg}>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 4v5h5" />
    </svg>
);
