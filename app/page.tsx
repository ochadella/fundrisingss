'use client';

import {
    useCallback,
    useEffect,
    useRef,
    useState
} from 'react';

import Login from '../components/layout/Login';
import Sidebar from '../components/layout/Sidebar';
import BrandLogo from '../components/layout/BrandLogo';
import Overview from '../components/dashboard/Overview';
import Profiles from '../components/fundraising/Profiles';
import Donors from '../components/fundraising/Donors';
import Journal from '../components/fundraising/Journal';
import Followup from '../components/fundraising/Followup';
import AdminPanel from '../components/admin/AdminPanel';
import ChangePassword from '../components/layout/ChangePassword';
import ProfilePage from '../components/profile/ProfilePage';
import { Skeleton } from '../components/dashboard/Visuals';

import { api, setActAs } from '../lib/format';

import type {
    DashboardData,
    Page,
    User,
    Workspace
} from '../lib/types';

export default function Home() {
    const [user, setUser] = useState<User | null>(null);
    const [checking, setChecking] = useState(true);
    const [page, setPage] = useState<Page>('dashboard');
    const [month, setMonth] = useState('all');
    const [wipe, setWipe] = useState(false);
    const [scope, setScope] = useState<'riani' | 'galis'>('riani');
    const [showPw, setShowPw] = useState(false);

    // Menu geser di layar kecil.
    const [menu, setMenu] = useState(false);

    // Lembaran gelap menyapu layar saat pindah halaman; isi diganti di tengah sapuan.
    const go = useCallback((next: Page) => {
        setMenu(false);

        if (next === page) return;

        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setPage(next);
            return;
        }

        setWipe(true);
        setTimeout(() => setPage(next), 280);
        setTimeout(() => setWipe(false), 620);
    }, [page]);

    const [dash, setDash] = useState<DashboardData | null>(null);
    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [error, setError] = useState('');

    const requestVersion = useRef(0);

    const reloadUser = useCallback(async () => {
        try { setUser(await api<User>('me')); } catch { /* biarkan tampilan lama */ }
    }, []);

    // Angka di menu Pantau aktivitas tetap ada selama halamannya terbuka,
    // dan baru hilang setelah admin pindah ke menu lain.
    const auditBase = useRef<string | null>(null);
    const prevPage = useRef<Page>('dashboard');

    useEffect(() => {
        if (page !== 'admin-audit') auditBase.current = user?.auditSeenAt ?? null;

        if (prevPage.current === 'admin-audit' && page !== 'admin-audit' && user?.role === 'admin') {
            void api('audit/seen', 'POST').then(reloadUser).catch(() => {});
        }

        prevPage.current = page;
    }, [page, user, reloadUser]);

    const loadUser = useCallback(async () => {
        setChecking(true);

        try {
            const currentUser = await api<User>('me');

            setUser(currentUser);
            setPage('dashboard');
        } catch {
            setUser(null);
        } finally {
            setChecking(false);
        }
    }, []);

    useEffect(() => {
        void loadUser();
    }, [loadUser]);

    const refresh = useCallback(async () => {
        if (!user) return;

        const request = ++requestVersion.current;

        // Admin yang membuka halaman kerja bertindak sebagai Individual/Corporate.
        setActAs(user.role === 'admin' && ['profiles', 'journal', 'review', 'followup'].includes(page) ? scope : '');

        try {
            const [dashboardData, ownWorkspace] =
                await Promise.all([
                    api<DashboardData>('dashboard?month=' + month),
                    api<Workspace>('workspace')
                ]);

            if (request !== requestVersion.current) return;

            setDash(dashboardData);
            setWorkspace(ownWorkspace);
            setError('');
        } catch (err) {
            if (request === requestVersion.current) {
                setError((err as Error).message);
            }
        }
    }, [user, month, page, scope]);

    useEffect(() => {
        void refresh();

        if (!user) return;

        const timer = setInterval(() => {
            void refresh();
        }, 8000);

        return () => {
            clearInterval(timer);
            requestVersion.current++;
        };
    }, [refresh, user]);

    // Selama halaman terbuka, tarik perubahan terbaru dari Google Sheets tiap ~20 detik.
    // Hasilnya ikut tampil lewat penyegaran data di atas.
    useEffect(() => {
        if (!user) return;

        const tick = () => {
            if (document.visibilityState === 'visible') void api('sync-sheets/auto', 'POST').catch(() => {});
        };

        tick();

        const timer = setInterval(tick, 20000);

        return () => clearInterval(timer);
    }, [user]);

    const changeMonth = (value: string) => {
        requestVersion.current++;
        setMonth(value);
    };

    const logout = async () => {
        requestVersion.current++;
        setChecking(true);

        try {
            await api('logout', 'POST');
        } finally {
            requestVersion.current++;

            setUser(null);
            setDash(null);
            setWorkspace(null);
            setMonth('all');
            setPage('dashboard');
            setError('');
            setChecking(false);
        }
    };

    if (checking) {
        return (
            <div className="loading">
                Memeriksa sesi…
            </div>
        );
    }

    if (!user) {
        return <Login onLogin={loadUser} />;
    }

    if (user.mustChange) {
        return <ChangePassword forced onDone={loadUser} onLogout={logout} />;
    }

    return (
        <div className={'shell' + (menu ? ' menu-open' : '')}>
            {wipe && <div className="page-wipe" aria-hidden="true" />}

            <div className="m-bar">
                <button type="button" className="m-burger" aria-label={menu ? 'Tutup menu' : 'Buka menu'} aria-expanded={menu} onClick={() => setMenu(o => !o)}>
                    <span /><span /><span />
                </button>

                <BrandLogo />
            </div>

            <div className="m-overlay" onClick={() => setMenu(false)} aria-hidden="true" />

            <Sidebar
                user={user}
                page={page}
                onPage={go}
                onLogout={logout}
                actAs={scope}
                onActAs={(next) => { if (next === scope) return; requestVersion.current++; setWorkspace(null); setScope(next); }}
                onPassword={() => setShowPw(true)}
                onProfile={() => go('profile')}
            />

            {showPw && (
                <ChangePassword onClose={() => setShowPw(false)} onDone={() => setShowPw(false)} />
            )}

            <main className="main">
                <header className="topbar">
                    <span>
                        Workspace internal / Fundraising 2026
                    </span>

                    <span className="tag">
                        {user.roleName || (user.role === 'riani'
                            ? 'Individual'
                            : user.role === 'galis'
                                ? 'Corporate'
                                : 'Admin')}
                    </span>
                </header>

                <div className="content">
                    {error && (
                        <div className="error">
                            {error}{' '}

                            <button
                                className="secondary"
                                onClick={refresh}
                            >
                                Coba lagi
                            </button>
                        </div>
                    )}

                    {!dash || !workspace ? (
                        <Skeleton />
                    ) : (
                        <div key={page} className="page-in">
                            {page === 'profile' && (
                                <ProfilePage user={user} onSaved={reloadUser} onPassword={() => setShowPw(true)} dash={dash} />
                            )}

                            {page === 'dashboard' && (
                                <Overview
                                    key={user.user ?? user.role}
                                    name={user.name}
                                    role={user.role}
                                    data={dash}
                                    workspace={workspace}
                                    month={month}
                                    onMonth={changeMonth}
                                    onRefresh={refresh}
                                />
                            )}

                            {user.role === 'admin' && page.startsWith('admin-') && (
                                <AdminPanel
                                    key={page}
                                    view={page.slice(6) as 'review' | 'akad' | 'audit' | 'users' | 'roles'}
                                    data={workspace}
                                    seenAt={auditBase.current}
                                    me={user?.user || ''}
                                    onRefresh={async () => { await refresh(); await reloadUser(); }}
                                />
                            )}

                            {page === 'donors' && (
                                <Donors onChanged={refresh} />
                            )}

                            {page === 'profiles' && (
                                <Profiles
                                    key={user.role === 'admin' ? scope : user.role}
                                    role={user.role === 'admin' ? scope : user.role}
                                    data={workspace}
                                    onRefresh={refresh}
                                />
                            )}

                            {page === 'followup' && (
                                <Followup
                                    key={user.role === 'admin' ? scope : user.role}
                                    role={user.role === 'admin' ? scope : user.role}
                                    name={user.name}
                                    isAdmin={user.role === 'admin'}
                                    data={workspace}
                                    onRefresh={refresh}
                                />
                            )}

                            {(page === 'journal' || page === 'review') && (
                                <Journal
                                    key={page + (user.role === 'admin' ? scope : user.role)}
                                    role={user.role === 'admin' ? scope : user.role}
                                    isAdmin={user.role === 'admin'}
                                    data={workspace}
                                    review={page === 'review'}
                                    onRefresh={refresh}
                                />
                            )}
                        </div>
                    )}

                    <footer>
                        Seribu Senyum Foundation · Internal workspace

                        <span>
                            Data 2026 · belum audit Finance
                        </span>
                    </footer>
                </div>
            </main>
        </div>
    );
}
