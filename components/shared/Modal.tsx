'use client';

import {
    useEffect,
    useId,
    useRef,
    useState,
    type ReactNode
} from 'react';

import { createPortal } from 'react-dom';

type Props = {
    title: string;
    description?: string;
    children: ReactNode;
    wide?: boolean;
    busy?: boolean;
    onClose: () => void;
};

export default function Modal({
    title,
    description,
    children,
    wide,
    busy = false,
    onClose
}: Props) {
    const [mounted, setMounted] = useState(false);

    const panel = useRef<HTMLElement>(null);
    const closeButton = useRef<HTMLButtonElement>(null);
    const latest = useRef({ busy, onClose });
    const titleId = useId();

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        latest.current = { busy, onClose };
    }, [busy, onClose]);

    useEffect(() => {
        if (!mounted) return;

        const previous =
            document.activeElement as HTMLElement | null;

        const previousOverflow =
            document.body.style.overflow;

        document.body.style.overflow = 'hidden';

        closeButton.current?.focus();

        const keydown = (event: KeyboardEvent) => {
            if (
                event.key === 'Escape' &&
                !latest.current.busy
            ) {
                event.preventDefault();
                latest.current.onClose();
            }

            if (event.key === 'Tab') {
                const items =
                    panel.current?.querySelectorAll<HTMLElement>(
                        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]'
                    );

                if (!items?.length) return;

                const first = items[0];
                const last = items[items.length - 1];

                if (
                    event.shiftKey &&
                    document.activeElement === first
                ) {
                    event.preventDefault();
                    last.focus();
                } else if (
                    !event.shiftKey &&
                    document.activeElement === last
                ) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };

        document.addEventListener('keydown', keydown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', keydown);
            previous?.focus();
        };
    }, [mounted]);

    if (!mounted) return null;

    return createPortal(
        <div
            className="overlay"
            onMouseDown={event => {
                if (
                    event.target === event.currentTarget &&
                    !busy
                ) {
                    onClose();
                }
            }}
        >
            <section
                ref={panel}
                className={wide ? 'card modal wide' : 'card modal'}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div className="modal-header">
                    <div>
                        <h2 id={titleId}>{title}</h2>

                        {description && <p>{description}</p>}
                    </div>

                    <button
                        ref={closeButton}
                        className="secondary modal-close"
                        type="button"
                        aria-label="Tutup dialog"
                        disabled={busy}
                        onClick={onClose}
                    >
                        ×
                    </button>
                </div>

                {children}
            </section>
        </div>,
        document.body
    );
}