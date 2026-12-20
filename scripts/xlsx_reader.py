import zipfile,xml.etree.ElementTree as E,re,collections,glob
NS={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
def read(p,sheet):
 z=zipfile.ZipFile(p); w=E.fromstring(z.read('xl/workbook.xml')); rel=E.fromstring(z.read('xl/_rels/workbook.xml.rels')); targets={x.get('Id'):x.get('Target') for x in rel}; node=next(x for x in w.findall('m:sheets/m:sheet',NS) if x.get('name')==sheet); path=targets[node.get('{'+NS['r']+'}id')]; path=path.lstrip('/') if path.startswith('/') else 'xl/'+path
 ss=[]
 if 'xl/sharedStrings.xml' in z.namelist(): ss=[''.join(t.text or '' for t in x.iter('{'+NS['m']+'}t')) for x in E.fromstring(z.read('xl/sharedStrings.xml'))]
 rows={}
 for r in E.fromstring(z.read(path)).findall('m:sheetData/m:row',NS):
  a={}
  for c in r.findall('m:c',NS):
   k=re.match('[A-Z]+',c.get('r')).group(); v=c.find('m:v',NS); t=c.get('t'); val=v.text if v is not None else None
   if t=='s' and val is not None: val=ss[int(val)]
   elif t=='inlineStr': val=''.join(x.text or '' for x in c.iter('{'+NS['m']+'}t'))
   elif t not in ('str','e','b') and val is not None:
    try: val=float(val); val=int(val) if val.is_integer() else val
    except:pass
   if val not in (None,''):a[k]=val
  if a:rows[int(r.get('r'))]=a
 return rows
if __name__=='__main__':
 p=glob.glob('/mnt/data/2026*.xlsx')[0]; r=read(p,'JURNAL');print('HEADER',r[1]);print('sample masked',[(i,{k:v for k,v in a.items() if k in 'AEGHIJK'}) for i,a in list(r.items())[1:12]]);print('rows',len(r)-1)
 for k in ['G','H','I','K']:print(k,collections.Counter(str(a.get(k,'')).strip() for i,a in r.items() if i>1).most_common(40))
 for p,s in [(p,'NO.ID'),(glob.glob('/mnt/data/DATABASE*.xlsx')[0],'DATABASE')]:
  r=read(p,s);print(s,len(r),[(i,list(a.keys())) for i,a in list(r.items())[:7]],r.get(2) if s=='NO.ID' else r.get(3))
