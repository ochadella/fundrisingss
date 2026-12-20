'use client';

import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type Props = {
    title: string;
    subtitle?: string;
    onClose?: () => void;
    wide?: boolean;
    children: ReactNode;
};

// Jendela pop-up di atas seluruh halaman. Tanpa onClose, jendela tidak bisa ditutup (dipakai untuk wajib ganti password).
export default function Popup({ title, subtitle, onClose, wide, children }: Props) {
    useEffect(() => {
        if (!onClose) return;

        const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };

        window.addEventListener('keydown', handler);

        return () => window.removeEventListener('keydown', handler);
    }, [onClose]);

    return createPortal(
        <div className="modal-overlay" onClick={onClose}>
            <div
                className={'modal-card' + (wide ? ' wide' : '')}
                role="dialog"
                aria-modal="true"
                onClick={e => e.stopPropagation()}
            >
                <div className="modal-head">
                    <div>
                        <h2 className="d5-big-title">{title}</h2>
                        {subtitle && <p>{subtitle}</p>}
                    </div>

                    {onClose && (
                        <button type="button" className="d5-btn ghost" onClick={onClose}>Tutup</button>
                    )}
                </div>

                {children}
            </div>
        </div>,
        document.body
    );
}
