"""Ganti data transaksi dan donatur di private/state.json dengan isi private/seed.json.
Akun, peran, pengaturan, audit, dan inbox tetap. Cadangan dibuat dulu."""
import json, shutil, sys, datetime as dt
from pathlib import Path
d = Path(sys.argv[1] if len(sys.argv) > 1 else 'private')
state_p, seed_p = d / 'state.json', d / 'seed.json'
seed = json.loads(seed_p.read_text())
if state_p.exists():
    shutil.copy(state_p, d / ('state.cadangan-' + dt.datetime.now().strftime('%Y%m%d-%H%M%S') + '.json'))
    st = json.loads(state_p.read_text())
else:
    st = {'version': 0, 'audit': []}
for k in ('transactions', 'profiles', 'importSummary'):
    st[k] = seed[k]
st['reminders'] = []
st['dataMode'] = 'private'
st['version'] = st.get('version', 0) + 1
st.setdefault('audit', []).append({'role': 'admin', 'action': 'import_sps_2026', 'id': 'sps-2026', 'at': dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00', 'Z')})
state_p.write_text(json.dumps(st), encoding='utf-8')
state_p.chmod(0o600)
print('selesai:', len(st['transactions']), 'transaksi,', len(st['profiles']), 'donatur')
