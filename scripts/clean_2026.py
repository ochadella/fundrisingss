"""Import snapshot of journal and identity spreadsheets. No source workbook modifications."""
import argparse,json,re,datetime as dt,collections,decimal,unicodedata
from pathlib import Path
from xlsx_reader import read

def clean(v): return ' '.join(unicodedata.normalize('NFKC',str(v if v is not None else '')).split())
def key(v):return clean(v).upper()
def amount(v):
    if isinstance(v,(int,float)) and not isinstance(v,bool):
        try:return int((decimal.Decimal(str(v))*100).quantize(decimal.Decimal('1')))
        except decimal.InvalidOperation:return None
    return None

def date(v):
    if isinstance(v,(int,float)):
        try:return (dt.datetime(1899,12,30)+dt.timedelta(days=v)).date().isoformat()
        except (ValueError,OverflowError):pass
    return ''
def category(v):
    if v=='DONASI PERSONAL':return 'personal'
    if v=='CSR & GRANTS':return 'csr'
    if v in {'H.KAMILA','H.SAIM','H.PDC','H.PDC - PENGAJUAN','H.HOMPIMPA','H.AMI','H.ABS'}:return 'holding'
    if v=='EVENT & TICKETING':return 'event'
    if v=='PITCHING':return 'pitching'
    return 'unassigned'

CORP=re.compile(r"^(PT|CV|UD|PD|YAYASAN|YPI|SEKOLAH|BANK|KOPERASI|HIMPUNAN|OSIS|KARYAWAN|DINAS|MASJID|PONDOK|PESANTREN|KOMUNITAS|IKA (KIMIA|FARMASI|TEKNIK|UNAIR|UNESA)|SMA|SMP|SD|TK|MI|MTS|RS|RSU|KLINIK|APOTEK|TOKO)[. ]|^(HALOSIS)[. ]")
def corporate(name):
    return bool(CORP.search(key(name)+' '))

def main(journal,master,out):
    rows=read(journal,'JURNAL'); contacts=collections.defaultdict(list)
    for path,tab,start,mapping in [(journal,'NO.ID',3,('A','B','C','D')),(master,'DATABASE',4,('A','B','D','C'))]:
        for n,a in read(path,tab).items():
            if n<start:continue
            id,name,phone,address=[clean(a.get(k)) for k in mapping]
            if id and name:contacts[key(id)].append((name,phone,address,tab,n))
    allrows=[(n,a) for n,a in rows.items() if n>1 and any(clean(a.get(k)) for k in 'ABCDEFGHIJK')]
    receipt_counts=collections.Counter(key(a.get('C')) for _,a in allrows if clean(a.get('C')))
    exact=collections.Counter(tuple(key(a.get(k)) for k in 'ABCDEFGHIJK') for _,a in allrows)
    names_by_id=collections.defaultdict(set)
    for _,a in allrows:
        if key(a.get('B')) and key(a.get('D')):names_by_id[key(a.get('B'))].add(key(a.get('D')))
    tx=[]; profiles={}
    for n,a in allrows:
        d,id,receipt,name,amt,note,mutation,status,fund,bank,rawcat=[a.get(k) for k in 'ABCDEFGHIJK']; id,name,receipt,fund,rawcat=map(clean,(id,name,receipt,fund,rawcat)); cat=category(key(rawcat)); owner='riani' if cat=='personal' else 'galis' if cat in ('csr','holding') else 'unassigned'
        moved=False
        if cat=='personal' and corporate(name):cat='csr';owner='galis';moved=True
        if owner=='unassigned':owner='galis' if corporate(name) else 'riani'
        cents=amount(amt); day=date(d); flags=[]; blocking=[]
        def flag(code,block=False):
            flags.append(code)
            if block:blocking.append(code)
        if not day.startswith('2026-'):flag('tanggal_tidak_valid',True)
        if cents is None or cents<=0:flag('nominal_tidak_valid',True)
        if key(status)!='MASUK':flag('status_bukan_masuk',True)
        if clean(mutation) or 'MUTASI' in key(fund):flag('mutasi_perlu_rekonsiliasi',True)
        if 'NON TUNAI' in key(fund):flag('non_tunai',True)
        if cat=='unassigned':flag('klasifikasi_belum_diputuskan',True)
        if moved:flag('perusahaan_ke_galis')
        if not id:flag('id_kosong')
        if not name:flag('nama_kosong')
        if not receipt:flag('kwitansi_kosong')
        elif receipt_counts[key(receipt)]>1:flag('kwitansi_berulang',True)
        if exact[tuple(key(a.get(k)) for k in 'ABCDEFGHIJK')]>1:flag('baris_identik',True)
        if not fund:flag('akad_kosong')
        if id and len(names_by_id[key(id)])>1:flag('nama_berbeda_satu_id')
        # Don't merge different names or missing IDs without confirmation; separate per owner.
        pid=f'{owner}:{key(id)}:{key(name)}' if id and name else f'{owner}:ROW:{n}'
        if pid not in profiles:
            matching=[c for c in contacts.get(key(id),[]) if key(c[0])==key(name)] if id and name else []
            phones={c[1] for c in matching if c[1]}; addresses={c[2] for c in matching if c[2]}
            if len(phones)>1 or len(addresses)>1:flag('kontak_berbeda')
            profiles[pid]={'id':pid,'sourceId':id,'name':name or 'Nama belum diisi','owner':owner,'phone':next(iter(phones)) if len(phones)==1 else '', 'address':next(iter(addresses)) if len(addresses)==1 else '', 'note':'','interest':'','relationship':'Belum dinilai'}
        tx.append({'id':f'J2026-{n}','profileId':pid,'date':day,'receipt':receipt,'amountMinor':cents,'rawAmount':clean(amt),'category':cat,'rawCategory':rawcat,'owner':owner,'fund':fund,'bank':clean(bank),'note':clean(note),'rawStatus':clean(status),'rawMutation':clean(mutation),'review': 'review' if blocking else 'included','flags':flags,'blockingFlags':blocking,'sourceRow':n})
    summary={'sourceRows':len(tx),'includedRows':sum(t['review']=='included' for t in tx),'reviewRows':sum(t['review']=='review' for t in tx),'includedMinor':sum(t['amountMinor'] or 0 for t in tx if t['review']=='included'),'rawNumericMinor':sum(t['amountMinor'] or 0 for t in tx),'profileCount':len(profiles),'flags':dict(collections.Counter(f for t in tx for f in t['flags'])),'categoryRows':dict(collections.Counter(t['category'] for t in tx))}
    state={'version':0,'transactions':tx,'profiles':list(profiles.values()),'audit':[],'importSummary':summary}
    out=Path(out);out.mkdir(parents=True,exist_ok=True);(out/'seed.json').write_text(json.dumps(state,ensure_ascii=False,indent=2));(out.parent/'docs'/'import-summary.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('journal');p.add_argument('master');p.add_argument('--out',default='private');a=p.parse_args();main(a.journal,a.master,a.out)
