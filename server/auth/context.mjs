import { AsyncLocalStorage } from 'node:async_hooks';

// Menyimpan siapa pelaku request saat ini, supaya setiap catatan audit
// otomatis tahu akun asli (bukan hanya peran) yang melakukan perubahan.
export const actorStore = new AsyncLocalStorage();

export const setActor = session => actorStore.enterWith(session || null);

export const currentActor = () => actorStore.getStore() || null;
