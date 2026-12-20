import ExcelJS from 'exceljs';

import { readState } from '../data/store.mjs';
import { CATEGORIES, HttpError } from './fundraising.mjs';

// Pratinjau kategori: hanya baca, terbuka untuk semua akun yang login.
// Mengubah data tetap hanya lewat Jurnal oleh pemegang kategorinya.
const SHOWN = CATEGORIES.filter(c => c !== 'unassigned');

export async function folderRows(category, month = 'all') {
    if (!SHOWN.includes(category)) {
        throw new HttpError(404, 'Kategori tidak ditemukan.');
    }

    if (month !== 'all' && !/^(0[1-9]|1[0-2])$/.test(month)) {
        throw new HttpError(400, 'Bulan tidak valid.');
    }

    const state = await readState();
    const names = new Map(state.profiles.map(p => [p.id, p.name]));

    return state.transactions
        .filter(t =>
            !t.deletedAt &&
            t.review === 'included' &&
            t.category === category &&
            (month === 'all' || String(t.date || '').slice(5, 7) === month)
        )
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .map(t => ({
            id: t.id,
            date: t.date,
            name: names.get(t.profileId) || '',
            fund: t.fund || '',
            receipt: t.receipt || '',
            amountMinor: t.amountMinor || 0
        }));
}

export async function folderExport(category, month, format) {
    const rows = await folderRows(category, month);
    const header = ['TANGGAL', 'NAMA', 'AKAD', 'NO. KWITANSI', 'NOMINAL'];
    const name = `KATEGORI-${category.toUpperCase()}-${month === 'all' ? 'SEMUA-BULAN' : month}-2026`;
    const display = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';

    if (format === 'csv') {
        const esc = v => {
            let s = v === null || v === undefined ? '' : String(v);
            if (typeof v === 'number') s = s.replace('.', ',');
            else if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
        };

        const lines = [header, ...rows.map(r => [display(r.date), r.name, r.fund, r.receipt, r.amountMinor / 100])];

        return {
            name: name + '.csv',
            type: 'text/csv;charset=utf-8',
            body: '\uFEFF' + lines.map(l => l.map(esc).join(';')).join('\r\n')
        };
    }

    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('KATEGORI', { views: [{ state: 'frozen', ySplit: 1 }] });

    sheet.addRow(header);

    const head = sheet.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2D3979' } }; });

    for (const r of rows) {
        sheet.addRow([r.date ? new Date(r.date + 'T00:00:00Z') : null, r.name, r.fund, r.receipt, r.amountMinor / 100]);
    }

    sheet.getColumn(1).numFmt = 'dd/mm/yyyy';
    sheet.getColumn(5).numFmt = '"Rp" #,##0';
    [13, 32, 22, 18, 18].forEach((w, i) => { sheet.getColumn(i + 1).width = w; });

    return {
        name: name + '.xlsx',
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from(await book.xlsx.writeBuffer())
    };
}
