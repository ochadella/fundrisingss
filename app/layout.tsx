import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import '@fontsource-variable/plus-jakarta-sans';
import './globals.css';
import './v3.css';
import './v4.css';
import './v5.css';

export const metadata: Metadata = {
    title: 'Seribu Senyum | Fundraising Workspace',
    description: 'Workspace internal fundraising',
    icons: {
        icon: 'https://res.cloudinary.com/kyfyfkw0/image/upload/v1797773942/Brand_Guidelines_-_SERIBU_SENYUM_2026_1.png',
        apple: 'https://res.cloudinary.com/kyfyfkw0/image/upload/v1797773942/Brand_Guidelines_-_SERIBU_SENYUM_2026_1.png'
    }
};

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover'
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
