export type Role = 'riani' | 'galis' | 'admin';

export type Category =
    | 'personal'
    | 'csr'
    | 'holding'
    | 'event'
    | 'pitching'
    | 'unassigned';

export type User = {
    user?: string;
    role: Role;
    name: string;
    roleName?: string;
    mustChange?: boolean;
    builtin?: boolean;
    email?: string;
    phone?: string;
    position?: string;
    unread?: number;
    auditSeenAt?: string | null;
    lastLoginAt?: string;
    createdAt?: string;
};

export type Transaction = {
    id: string;
    profileId: string;
    date: string;
    receipt: string;
    amountMinor: number | null;
    category: Category;
    rawCategory: string;
    fund: string;
    bank: string;
    note: string;
    review: 'included' | 'review';
    checkStatus?: 'perlu_dicek' | 'diproses' | 'selesai';
    flags: string[];
    sourceRow: number | null;
    rawAmount?: string;
};

export type Profile = {
    id: string;
    sourceId: string;
    name: string;
    phone: string;
    address: string;
    interest: string;
    note: string;
    relationship: string;
    archivedAt?: string;
    totalMinor: number;
    count: number;
    last: string;
    lastReminderAt?: string;
    categoryHint?: Category;
    funds: string[];
    categories: Category[];
};

export type Workspace = {
    transactions: Transaction[];
    profiles: Profile[];
    reminderTemplate?: string;
    version: number;
};

export type DashboardData = {
    dataMode: 'demo' | 'private';
    version: number;
    year: string;
    selectedMonth: string;
    totalMinor: number;
    totalDonors: number;
    activeDonors: number;
    transactionCount: number;
    includedCount: number;
    reviewCount: number;
    rawCount: number;
    categories: {
        category: Category;
        amountMinor: number;
        count: number;
    }[];
    months: {
        month: string;
        amountMinor: number;
    }[];
    topDonors: {
        label: string;
        amountMinor: number;
        count: number;
    }[];
    holding: {
        code: string;
        amountMinor: number;
        count: number;
    }[];
    importSummary: {
        sourceRows: number;
        reviewRows: number;
        includedRows: number;
        rawNumericMinor: number;
        includedMinor: number;
    };
};

export type Page =
    | 'dashboard'
    | 'profiles'
    | 'donors'
    | 'journal'
    | 'review'
    | 'admin-review'
    | 'admin-akad'
    | 'admin-audit'
    | 'admin-users'
    | 'admin-roles'
    | 'profile'
    | 'followup';
