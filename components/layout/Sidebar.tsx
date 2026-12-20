import type { Page, User } from '../../lib/types';

import BrandLogo from './BrandLogo';
import NavIcon from './NavIcon';

type Props = {
    user: User;
    page: Page;
    onPage: (page: Page) => void;
    onLogout: () => void;
    actAs: 'riani' | 'galis';
    onActAs: (scope: 'riani' | 'galis') => void;
    onPassword?: () => void;
    onProfile?: () => void;
};

type NavItem = [Page, string];

export default function Sidebar({
    user,
    page,
    onPage,
    onLogout,
    actAs,
    onActAs,
    onPassword,
    onProfile
}: Props) {
    const admin = user.role === 'admin';
    const personal = (admin ? actAs : user.role) === 'riani';

    const roleName = user.roleName
        ? user.roleName
        : admin
        ? 'Administrator'
        : personal
            ? 'Individual Fundraising'
            : 'Corporate Fundraising';

    const shared: NavItem[] = [
        ['dashboard', 'Dashboard'],
        ['donors', 'Donatur']
    ];

    const adminItems: NavItem[] = [
        ['admin-users', 'Kelola akun'],
        ['admin-roles', 'Kelola peran'],
        ['admin-audit', 'Pantau aktivitas'],
        ['admin-review', 'Antrean review'],
        ['admin-akad', 'Pemetaan akad']
    ];

    const own: NavItem[] = [
        ['profiles', personal ? 'Donatur personal' : 'Donatur perusahaan'],
        ['followup', 'Follow-up donatur'],
        ['journal', 'Jurnal saya'],
        ['review', 'Review data saya']
    ];

    const renderNav = (items: NavItem[]) =>
        items.map(([id, label]) => (
            <button
                key={id}
                type="button"
                className={page === id ? 'nav active' : 'nav'}
                aria-current={page === id ? 'page' : undefined}
                onClick={() => onPage(id)}
            >
                <span className="nav-icon">
                    <NavIcon name={id} />
                </span>

                {label}

                {id === 'admin-audit' && (user.unread || 0) > 0 && <em className="nav-badge">{(user.unread || 0) > 99 ? '99+' : user.unread}</em>}

                {page === id && <i />}
            </button>
        ));

    return (
        <aside className="sidebar">
            <div className="brand">
                <BrandLogo />

                <small>Fundraising workspace</small>
            </div>

            <nav
                className="sidebar-nav"
                aria-label="Navigasi workspace"
            >
                <div className="nav-label">
                    Workspace bersama
                </div>

                {renderNav(shared)}

                <div className="nav-label">
                    {roleName}
                </div>

                {renderNav(admin ? adminItems : own)}

                {admin && (
                    <>
                        <div className="nav-label">
                            Bekerja sebagai
                        </div>

                        <div className="seg act-as" role="group" aria-label="Bekerja sebagai">
                            <button type="button" className={actAs === 'riani' ? 'on' : ''} onClick={() => onActAs('riani')}>Individual</button>
                            <button type="button" className={actAs === 'galis' ? 'on' : ''} onClick={() => onActAs('galis')}>Corporate</button>
                        </div>

                        {renderNav(own)}
                    </>
                )}
            </nav>

            <div className="side-bottom">
                <div className="workspace">
                    <span className="avatar">
                        {(user.name || '?')[0].toUpperCase()}
                    </span>

                    <div>
                        <b>{user.name}</b>
                        <small>{roleName}</small>
                    </div>
                </div>

                {onProfile && (
                    <button className={page === 'profile' ? 'nav active' : 'nav'} type="button" onClick={onProfile}>
                        <span className="nav-icon">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <circle cx="12" cy="8" r="4" />
                                <path d="M4 21a8 8 0 0 1 16 0" />
                            </svg>
                        </span>

                        Profil saya
                    </button>
                )}

                {onPassword && (
                    <button className="nav" type="button" onClick={onPassword}>
                        <span className="nav-icon">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect x="4" y="11" width="16" height="9" rx="2.5" />
                                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                            </svg>
                        </span>

                        Ganti password
                    </button>
                )}

                <button
                    className="nav logout"
                    type="button"
                    onClick={onLogout}
                >
                    <span className="nav-icon">
                        <NavIcon name="logout" />
                    </span>

                    Keluar
                </button>
            </div>
        </aside>
    );
}
