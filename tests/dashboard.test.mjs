import test from 'node:test';

import assert from 'node:assert/strict';

import { readFile } from 'node:fs/promises';

import {
    buildDashboard
} from '../server/services/dashboard.mjs';

import {
    CATEGORIES
} from '../server/services/fundraising.mjs';


// ==================================================
// DASHBOARD TEST
// ==================================================

test(
    'Dashboard: agregat, filter, ranking anonim, dan rincian holding',

    async () => {


        // ==========================================
        // LOAD DATABASE
        // ==========================================

        const state = JSON.parse(
            await readFile(
                'private/seed.json',
                'utf8'
            )
        );


        // ==========================================
        // GET DASHBOARD DATA
        // ==========================================

        const all = buildDashboard(
            state,
            'all',
            CATEGORIES
        );

        const december = buildDashboard(
            state,
            '12',
            CATEGORIES
        );


        // ==========================================
        // TEST TOTAL DONASI
        // ==========================================

        assert.equal(
            all.totalMinor,
            state.importSummary.includedMinor
        );


        // ==========================================
        // TEST JUMLAH TRANSAKSI
        // ==========================================

        assert.equal(
            all.transactionCount,
            state.importSummary.includedRows
        );


        // ==========================================
        // TEST REVIEW DATA
        // ==========================================

        assert.equal(
            all.reviewCount,
            state.importSummary.reviewRows
        );


        // ==========================================
        // TEST GRAFIK BULANAN
        // ==========================================

        assert.equal(

            all.months.reduce(
                (s, m) => s + m.amountMinor,
                0
            ),

            all.totalMinor

        );


        // ==========================================
        // TEST FILTER BULAN
        // ==========================================

        assert.equal(
            december.totalMinor,
            all.months[11].amountMinor
        );

        assert.deepEqual(
            december.months,
            all.months
        );

        assert.equal(
            december.totalDonors,
            all.totalDonors
        );


        // ==========================================
        // TEST JUMLAH DONATUR AKTIF
        // ==========================================

        assert.ok(
            all.activeDonors <= all.totalDonors
        );


        // ==========================================
        // TEST TOP 10 DONATUR
        // ==========================================

        assert.ok(
            all.topDonors.length <= 10
        );


        // Memastikan identitas pribadi tidak ikut dikirim.
        assert.ok(

            all.topDonors.every(
                d =>
                    Object.keys(d)
                        .sort()
                        .join(',') === 'amountMinor,count,label'
            )

        );


        // Memastikan ranking diurutkan dari nominal terbesar.
        assert.ok(

            all.topDonors.every(
                (d, i, list) =>
                    i === 0 ||
                    d.amountMinor <= list[i - 1].amountMinor
            )

        );


        // ==========================================
        // TEST RINCIAN HOLDING
        // ==========================================

        assert.equal(

            all.holding.reduce(
                (s, h) => s + h.amountMinor,
                0
            ),

            all.categories.find(
                c => c.category === 'holding'
            ).amountMinor

        );


        // ==========================================
        // SIMULASI TRANSAKSI BARU
        // ==========================================

        const profile = state.profiles[0];

        state.transactions.push({

            profileId: profile.id,

            date: '2026-12-01',

            review: 'included',

            amountMinor: 10000000,

            category: 'holding',

            rawCategory: 'H.FUKUNO'

        });


        const after = buildDashboard(
            state,
            '12',
            CATEGORIES
        );


        const beforeHolding = december.holding.find(
            h => h.code === 'H.FUKUNO'
        ).amountMinor;


        // Memastikan rincian holding bertambah.
        assert.equal(

            after.holding.find(
                h => h.code === 'H.FUKUNO'
            ).amountMinor,

            beforeHolding + 10000000

        );


        // Memastikan total dashboard ikut bertambah.
        assert.equal(

            after.totalMinor,

            december.totalMinor + 10000000

        );

    }
);