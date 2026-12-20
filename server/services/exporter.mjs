import ExcelJS from 'exceljs';

import { workspace } from './fundraising.mjs';

// Susunan kolom meniru tab JURNAL dan tab rekap donatur per bulan
// pada spreadsheet "2026. Rekapitulasi Fundraising" buatan Mbak Riani.
const JOURNAL_HEADER = [
    'TANGGAL',
    'NO. ID',
    'NO. KWITANSI',
    'NAMA DONATUR',
    'NOMINAL',
    'CATATAN',
    'MUTASI',
    'STATUS',
    'AKAD',
    'BANK',
    'KLASIFIKASI'
];

const MONTHS = [
    'JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN',
    'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'
];

const RUPIAH = '"Rp" #,##0;-"Rp" #,##0;"Rp" -';
const NAVY = 'FF2D3979';

const toDate = iso =>
    iso ? new Date(iso + 'T00:00:00Z') : null;

const display = iso =>
    iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';

const rupiah = minor =>
    minor === null || minor === undefined ? null : minor / 100;

function csv(rows) {
    const esc = value => {
        let s = value === null || value === undefined ? '' : String(value);

        if (typeof value === 'number') {
            s = s.replace('.', ',');
        } else if (/^[=+\-@\t\r]/.test(s)) {
            s = "'" + s;
        }

        return '"' + s.replaceAll('"', '""') + '"';
    };

    // BOM + titik koma agar langsung rapi di Excel berbahasa Indonesia.
    return '\uFEFF' + rows.map(row => row.map(esc).join(';')).join('\r\n');
}

function styleHeader(row) {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    row.height = 22;

    row.eachCell(cell => {
        cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: NAVY }
        };
    });
}

function journalRows(data, only) {
    const names = new Map(data.profiles.map(p => [p.id, p]));

    return data.transactions
        .filter(t => only === 'all' || t.review === 'review')
        .sort((a, b) =>
            (a.sourceRow ?? 1e9) - (b.sourceRow ?? 1e9) ||
            String(a.date).localeCompare(String(b.date))
        )
        .map(t => {
            const profile = names.get(t.profileId);

            return {
                date: t.date,
                id: profile?.sourceId || '',
                receipt: t.receipt,
                name: profile?.name || '',
                amount: rupiah(t.amountMinor),
                note: t.note,
                mutation: t.rawMutation || '',
                status: t.rawStatus || '',
                fund: t.fund,
                bank: t.bank,
                category: t.rawCategory,
                flags: (t.flags || []).join(', ')
            };
        });
}

function recapRows(data) {
    const byProfile = new Map();

    for (const t of data.transactions) {
        if (t.review !== 'included' || !t.date) continue;

        const monthly = byProfile.get(t.profileId) || Array(12).fill(0);
        monthly[Number(t.date.slice(5, 7)) - 1] += (t.amountMinor || 0) / 100;
        byProfile.set(t.profileId, monthly);
    }

    return data.profiles
        .filter(p => byProfile.has(p.id))
        .sort((a, b) =>
            String(a.sourceId).localeCompare(String(b.sourceId), 'id', { numeric: true }) ||
            a.name.localeCompare(b.name, 'id')
        )
        .map(p => ({
            id: p.sourceId,
            name: p.name,
            phone: p.phone,
            address: p.address,
            note: p.note,
            monthly: byProfile.get(p.id)
        }));
}

export async function buildExport(role, kind, format, only = 'all') {
    const data = await workspace(role);
    const personal = role === 'riani';
    const stamp = new Date().toISOString().slice(0, 10);

    if (kind === 'journal') {
        const rows = journalRows(data, only);
        const header = only === 'review'
            ? [...JOURNAL_HEADER, 'PERLU DICEK']
            : JOURNAL_HEADER;

        const name = `JURNAL-2026-${personal ? 'PERSONAL' : role === 'galis' ? 'CORPORATE' : 'SEMUA'}${only === 'review' ? '-REVIEW' : ''}-${stamp}`;

        if (format === 'csv') {
            return {
                name: name + '.csv',
                type: 'text/csv;charset=utf-8',
                body: csv([
                    header,
                    ...rows.map(r => [
                        display(r.date), r.id, r.receipt, r.name, r.amount,
                        r.note, r.mutation, r.status, r.fund, r.bank, r.category,
                        ...(only === 'review' ? [r.flags] : [])
                    ])
                ])
            };
        }

        const book = new ExcelJS.Workbook();
        const sheet = book.addWorksheet('JURNAL', {
            views: [{ state: 'frozen', ySplit: 1 }]
        });

        sheet.addRow(header);
        styleHeader(sheet.getRow(1));

        for (const r of rows) {
            sheet.addRow([
                toDate(r.date), r.id, r.receipt, r.name, r.amount,
                r.note, r.mutation, r.status, r.fund, r.bank, r.category,
                ...(only === 'review' ? [r.flags] : [])
            ]);
        }

        const widths = [13, 11, 16, 30, 18, 28, 12, 10, 20, 12, 22, 28];
        widths.slice(0, header.length).forEach((w, i) => {
            sheet.getColumn(i + 1).width = w;
        });

        sheet.getColumn(1).numFmt = 'dd/mm/yyyy';
        sheet.getColumn(5).numFmt = RUPIAH;
        sheet.autoFilter = { from: 'A1', to: { row: 1, column: header.length } };

        return {
            name: name + '.xlsx',
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            body: Buffer.from(await book.xlsx.writeBuffer())
        };
    }

    // Rekap per donatur / mitra: baris 1 total, baris 2 header, lalu data.
    const rows = recapRows(data);
    const title = personal ? 'DONATUR' : role === 'galis' ? 'MITRA' : 'SEMUA';
    const header = ['NO. ID', title, 'TELP/WA', 'ALAMAT', 'NOTE', '2026', ...MONTHS];
    const monthTotals = MONTHS.map((_, i) => rows.reduce((s, r) => s + r.monthly[i], 0));
    const yearTotal = monthTotals.reduce((s, v) => s + v, 0);
    const name = `REKAP-${title}-2026-${stamp}`;

    if (format === 'csv') {
        return {
            name: name + '.csv',
            type: 'text/csv;charset=utf-8',
            body: csv([
                ['TOTAL', '', '', '', '', yearTotal, ...monthTotals],
                header,
                ...rows.map(r => [
                    r.id, r.name, r.phone, r.address, r.note,
                    r.monthly.reduce((s, v) => s + v, 0),
                    ...r.monthly
                ])
            ])
        };
    }

    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('REKAP ' + title, {
        views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }]
    });

    const last = rows.length + 2;
    const col = n => sheet.getColumn(n).letter;

    sheet.addRow(['TOTAL', '', '', '', '']);

    for (let c = 6; c <= 18; c++) {
        sheet.getRow(1).getCell(c).value = {
            formula: `SUM(${col(c)}3:${col(c)}${Math.max(last, 3)})`,
            result: c === 6 ? yearTotal : monthTotals[c - 7]
        };
    }

    sheet.addRow(header);
    styleHeader(sheet.getRow(2));

    rows.forEach((r, index) => {
        const rowNumber = index + 3;
        const row = sheet.addRow([r.id, r.name, r.phone, r.address, r.note, null, ...r.monthly]);

        row.getCell(6).value = {
            formula: `SUM(G${rowNumber}:R${rowNumber})`,
            result: r.monthly.reduce((s, v) => s + v, 0)
        };
    });

    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEAF5FB' }
    };

    for (let c = 6; c <= 18; c++) {
        sheet.getColumn(c).numFmt = RUPIAH;
        sheet.getColumn(c).width = c === 6 ? 18 : 15;
    }

    [12, 30, 16, 30, 24].forEach((w, i) => {
        sheet.getColumn(i + 1).width = w;
    });

    sheet.autoFilter = { from: 'A2', to: { row: 2, column: 18 } };

    return {
        name: name + '.xlsx',
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from(await book.xlsx.writeBuffer())
    };
}
