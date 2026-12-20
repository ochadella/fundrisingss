import {
    HOLDING_CODES,
    UNKNOWN_HOLDING
} from '../../lib/holding.mjs';

const YEAR = '2026';

const sum = rows =>
    rows.reduce(
        (total, row) => total + (row.amountMinor || 0),
        0
    );

const monthCodes = Array.from(
    { length: 12 },
    (_, index) => String(index + 1).padStart(2, '0')
);

const normalize = value =>
    String(value || '').trim().toUpperCase();

export function buildDashboard(state, month, categories, role = null) {
    const activeProfiles = state.profiles.filter(
        profile => !profile.deletedAt
    );

    const activeTransactions = state.transactions.filter(
        transaction => !transaction.deletedAt
    );

    const profiles = new Map(
        activeProfiles.map(profile => [profile.id, profile])
    );

    const donorKey = profileId => {
        const profile = profiles.get(profileId);

        return profile?.sourceId && profile?.name
            ? JSON.stringify([
                normalize(profile.sourceId),
                normalize(profile.name)
            ])
            : JSON.stringify(['profile', profileId]);
    };

    const rows = activeTransactions.filter(transaction =>
        (
            transaction.date?.startsWith(YEAR + '-') &&
            (
                month === 'all' ||
                transaction.date.slice(5, 7) === month
            )
        ) ||
        (month === 'all' && !transaction.date)
    );

    const includedYear = activeTransactions.filter(transaction =>
        transaction.date?.startsWith(YEAR + '-') &&
        transaction.review === 'included'
    );

    const included = includedYear.filter(transaction =>
        month === 'all' ||
        transaction.date.slice(5, 7) === month
    );

    const byDonor = new Map();

    for (const transaction of included) {
        if (
            !transaction.profileId ||
            !profiles.has(transaction.profileId)
        ) {
            continue;
        }

        const key = donorKey(transaction.profileId);

        const entry = byDonor.get(key) || {
            amountMinor: 0,
            count: 0,
            owner: profiles.get(transaction.profileId).owner,
            name: profiles.get(transaction.profileId).name
        };

        entry.amountMinor += transaction.amountMinor || 0;
        entry.count++;

        byDonor.set(key, entry);
    }

    // Dengan akun login: 10 terbesar milik akun itu sendiri, lengkap dengan nama.
    const topDonors = [...byDonor.values()]
        .filter(entry => !role || role === 'admin' || entry.owner === role)
        .sort((a, b) => b.amountMinor - a.amountMinor)
        .slice(0, 10)
        .map(entry => ({
            label: role ? entry.name : 'Donatur',
            amountMinor: entry.amountMinor,
            count: entry.count
        }));

    const holdingRows = included.filter(
        transaction => transaction.category === 'holding'
    );

    const holding = [
        ...HOLDING_CODES,
        UNKNOWN_HOLDING
    ].map(code => {
        const matches = holdingRows.filter(transaction => {
            const raw = normalize(transaction.rawCategory);

            return code === UNKNOWN_HOLDING
                ? !HOLDING_CODES.includes(raw)
                : raw === code;
        });

        return {
            code,
            count: matches.length,
            amountMinor: sum(matches)
        };
    });

    return {
        dataMode: state.dataMode || 'private',
        version: state.version,
        year: YEAR,
        selectedMonth: month,
        totalMinor: sum(included),

        totalDonors: new Set(
            activeProfiles.map(profile => donorKey(profile.id))
        ).size,

        activeDonors: byDonor.size,
        transactionCount: included.length,
        includedCount: included.length,
        reviewCount: rows.length - included.length,
        rawCount: rows.length,

        categories: categories.map(category => {
            const matches = included.filter(
                transaction => transaction.category === category
            );

            return {
                category,
                amountMinor: sum(matches),
                count: matches.length
            };
        }),

        months: monthCodes.map(code => ({
            month: code,
            amountMinor: sum(
                includedYear.filter(
                    transaction => transaction.date.slice(5, 7) === code
                )
            )
        })),

        topDonors,
        holding,
        importSummary: state.importSummary
    };
}
