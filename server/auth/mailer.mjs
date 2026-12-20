import { HttpError } from '../services/fundraising.mjs';

const cloud = () => Boolean(process.env.VERCEL || process.env.SUPABASE_URL);
const configured = () => Boolean(process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim());

// Mode lokal tanpa Gmail: kode dicetak di terminal server (tidak pernah dilakukan di cloud).
export const devMail = () => !configured() && !cloud();

export async function sendMail({ to, subject, text, html }) {
    if (!configured()) {
        if (cloud()) throw new HttpError(503, 'Pengiriman email belum dikonfigurasi. Hubungi admin.');

        console.log(`\n[MODE LOKAL] Email ke ${to}\n${subject}\n${text}\n`);

        return { dev: true };
    }

    let nodemailer;

    try {
        // Nama paket ditulis langsung supaya ikut terbawa ke build Vercel.
        nodemailer = (await import('nodemailer')).default;
    } catch {
        throw new HttpError(503, 'Paket nodemailer belum terpasang. Jalankan: npm install nodemailer');
    }

    const user = process.env.GMAIL_USER?.trim();
    const transport = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass: process.env.GMAIL_APP_PASSWORD?.trim() }
    });

    try {
        await transport.sendMail({ from: `"Seribu Senyum Workspace" <${user}>`, to, subject, text, html });
    } catch (err) {
        console.error('[EMAIL GAGAL]', err?.code || '', err?.responseCode || '', String(err?.response || err?.message || err).slice(0, 300));
        throw new HttpError(502, 'Gagal mengirim email. Cek GMAIL_USER dan GMAIL_APP_PASSWORD.');
    }

    return { dev: false };
}
