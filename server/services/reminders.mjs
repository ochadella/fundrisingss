import { randomBytes } from 'node:crypto';
import { readState, mutate } from '../data/store.mjs';
import { currentActor } from '../auth/context.mjs';
import { HttpError } from './fundraising.mjs';
import { DEFAULT_TEMPLATE } from './template.mjs';

export async function reminderSettings() {
    const state = await readState();

    return { reminderTemplate: state.settings?.reminderTemplate || DEFAULT_TEMPLATE };
}

export async function setReminderTemplate(role, input) {
    if (role !== 'admin') throw new HttpError(403, 'Hanya admin yang dapat mengubah template pesan.');

    const template = String(input.reminderTemplate || '').trim();

    if (template.length < 20 || template.length > 1200) throw new HttpError(400, 'Template 20–1200 karakter.');

    return mutate(state => {
        state.settings = { ...(state.settings || {}), reminderTemplate: template };
        state.audit ??= [];

        const who = currentActor();

        state.audit.push({
            role,
            ...(who ? { actor: who.user, actorName: who.name } : {}),
            action: 'set_template',
            id: 'reminder',
            at: new Date().toISOString()
        });

        return { ok: true };
    });
}

// Mencatat bahwa pengingat dibuka/dikirim ke seorang donatur (kanal: tautan WhatsApp).
export async function logReminder(role, profileId) {
    return mutate(state => {
        const profile = state.profiles.find(p => p.id === profileId && !p.deletedAt);

        if (!profile || (role !== 'admin' && profile.owner !== role)) {
            throw new HttpError(404, 'Profil tidak ditemukan.');
        }

        const who = currentActor();
        const at = new Date().toISOString();

        state.reminders ??= [];
        state.reminders.push({
            id: 'rem-' + randomBytes(5).toString('hex'),
            profileId,
            at,
            channel: 'wa-link',
            actor: who?.user || role,
            actorName: who?.name || role
        });

        state.audit ??= [];
        state.audit.push({
            role,
            ...(who ? { actor: who.user, actorName: who.name } : {}),
            action: 'send_reminder',
            id: profileId,
            at
        });

        return { ok: true, at };
    });
}
