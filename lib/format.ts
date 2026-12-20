import type { Category } from './types';
export const labels: Record<Category, string> = { personal: 'Donasi personal', csr: 'CSR & Grants', holding: 'Holding', event: 'Event & Ticketing', pitching: 'Pitching', unassigned: 'Belum dipetakan' };
export const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const money = (minor: number | null) => minor === null ? '-' : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(minor / 100);
export const compact = (minor: number) => new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(minor / 100);
// Admin boleh bekerja "sebagai" Individual atau Corporate; server tetap mencatat admin sebagai pelaku.
let actAs = '';
export const setActAs = (value: string) => { actAs = value; };
const extra = (): Record<string, string> => actAs ? { 'x-act-as': actAs } : {};
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> { const r = await fetch('/api/' + path, { method, cache: 'no-store', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...extra() }, body: body ? JSON.stringify(body) : undefined }); const value = await r.json(); if (!r.ok)
    throw new Error(value.error || 'Permintaan gagal.'); return value as T; }
export function exportCsv(name: string, rows: (string | number | null)[][]) { const esc = (x: string | number | null) => { let s = String(x ?? ''); if (/^[=+\-@\t\r]/.test(s))
    s = "'" + s; return '"' + s.replaceAll('"', '""') + '"'; }; const blob = new Blob(['\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url); }


export async function downloadFile(path: string) {
    const r = await fetch('/api/' + path, { cache: 'no-store', headers: extra() });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Unduhan gagal.');
    const name = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '')?.[1] || 'unduhan';
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
}
