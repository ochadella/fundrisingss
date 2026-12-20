'use client';

import { useState } from 'react';

const remoteLogo =
    'https://res.cloudinary.com/kyfyfkw0/image/upload/v1797687914/288738051_157304040156535_1775470900837487445_n.jpg';

export default function BrandLogo() {
    const [src, setSrc] = useState(remoteLogo);

    return (
        <span className="brand-logo">
            <img
                src={src}
                alt="Seribu Senyum"
                width={751}
                height={751}
                referrerPolicy="no-referrer"
                onError={() => {
                    if (src !== '/seribu-senyum.webp') {
                        setSrc('/seribu-senyum.webp');
                    }
                }}
            />
        </span>
    );
}