import type { Page } from '../../lib/types';

type IconName = Page | 'logout';

export default function NavIcon({
    name
}: {
    name: IconName;
}) {
    return (
        <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {name === 'dashboard' && (
                <>
                    <rect x="3" y="3" width="7" height="9" rx="1.6" />
                    <rect x="14" y="3" width="7" height="5" rx="1.6" />
                    <rect x="14" y="12" width="7" height="9" rx="1.6" />
                    <rect x="3" y="16" width="7" height="5" rx="1.6" />
                </>
            )}

            {name === 'donors' && (
                <>
                    <path d="M3 7h18M3 12h18M3 17h18" />
                    <circle cx="6" cy="7" r=".6" />
                    <circle cx="6" cy="12" r=".6" />
                    <circle cx="6" cy="17" r=".6" />
                </>
            )}

            {name === 'profiles' && (
                <>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                </>
            )}

            {name === 'followup' && (
                <>
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </>
            )}

            {name === 'journal' && (
                <>
                    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </>
            )}

            {name === 'review' && (
                <>
                    <rect x="8" y="2" width="8" height="4" rx="1" />
                    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                    <path d="m9 14 2 2 4-4" />
                </>
            )}

            {name === 'admin-roles' && (
                <>
                    <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
                    <path d="M9 12l2 2 4-4" />
                </>
            )}

            {name === 'admin-users' && (
                <>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M19 8v6M22 11h-6" />
                </>
            )}

            {name === 'admin-audit' && (
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
            )}

            {name === 'admin-review' && (
                <>
                    <path d="M22 12h-6l-2 3h-4l-2-3H2" />
                    <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
                </>
            )}

            {name === 'admin-akad' && (
                <>
                    <path d="M16 3h5v5M8 3H3v5" />
                    <path d="M12 22v-8.3a4 4 0 0 0-1.17-2.87L3 3" />
                    <path d="m15 9 6-6" />
                </>
            )}

            {name === 'logout' && (
                <>
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <path d="m16 17 5-5-5-5M21 12H9" />
                </>
            )}
        </svg>
    );
}
