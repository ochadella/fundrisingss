// Use: node --env-file=.env.local scripts/seed-cloud.mjs
import { readFile } from 'node:fs/promises';
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)
    throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
const payload = JSON.parse(await readFile('private/seed.json', 'utf8'));
if (payload.dataMode !== 'demo' && process.env.ALLOW_PRIVATE_CLOUD_IMPORT !== 'yes')
    throw new Error('Private data blocked. Confirm approved cloud access before setting ALLOW_PRIVATE_CLOUD_IMPORT=yes.');
const response = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/fundraising_state`, {
    method: 'POST',
    headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ id: 1, version: 0, payload }),
});
if (!response.ok)
    throw new Error(`Import failed (${response.status}); existing state is never overwritten.`);
console.log('Initial data imported.');

