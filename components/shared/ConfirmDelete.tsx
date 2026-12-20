'use client';

import { useRef, useState } from 'react';

import Modal from './Modal';

type Props = {
    title: string;
    description: string;
    onClose: () => void;
    onDelete: () => Promise<unknown>;
    onDeleted: () => void | Promise<void>;
    confirmLabel?: string;
    busyLabel?: string;
    note?: string;
};

export default function ConfirmDelete({
    title,
    description,
    onClose,
    onDelete,
    onDeleted,
    confirmLabel = 'Hapus',
    busyLabel = 'Menghapus...',
    note = 'Tindakan ini tidak dapat dibatalkan dari layar ini.'
}: Props) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pending = useRef(false);

    async function confirm() {
        if (pending.current) return;

        pending.current = true;
        setBusy(true);
        setError('');

        try {
            await onDelete();
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
            pending.current = false;
            return;
        }

        onClose();
        void onDeleted();
    }

    return (
        <Modal
            title={title}
            description={description}
            busy={busy}
            onClose={onClose}
        >
            <p className="confirm-note">
                {note}
            </p>

            {error && <p className="form-error">{error}</p>}

            <div className="form-actions">
                <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={onClose}
                >
                    Batal
                </button>

                <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={confirm}
                >
                    {busy ? busyLabel : confirmLabel}
                </button>
            </div>
        </Modal>
    );
}
