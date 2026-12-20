import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';
import './v3.css';
import './v4.css';
import './v5.css';

export const metadata: Metadata = {
    title: 'Seribu Senyum | Fundraising Workspace',
    description: 'Workspace internal fundraising'
};

export default function RootLayout({
    children
}: Readonly<{
    children: ReactNode;
}>) {
    return (
        <html lang="id">
            <body>
                {children}
            </body>
        </html>
    );
}
