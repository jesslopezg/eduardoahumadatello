import json, os, pathlib, datetime, urllib.request, urllib.parse
p=pathlib.Path('data/research.json')
data=json.loads(p.read_text()) if p.exists() else {}
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
def get(url):
    req=urllib.request.Request(url,headers={'Accept':'application/json','User-Agent':'AcademicProfileSync/1.0'})
    with urllib.request.urlopen(req,timeout=45) as r: return json.load(r)
def val(obj,key): return (obj.get(key) or {}).get('value')
try:
    raw=get('https://pub.orcid.org/v3.0/0000-0003-1698-5126/works')
    works=[]
    for group in raw.get('group',[]):
        s=group['work-summary'][0]
        title=val(s.get('title') or {},'title')
        if not title: continue
        doi=next((x['external-id-value'] for x in (s.get('external-ids') or {}).get('external-id',[]) if x.get('external-id-type')=='doi' and x.get('external-id-relationship')=='self'),None)
        works.append(dict(type=s.get('type'),title=title,year=val(s.get('publication-date') or {},'year'),venue=val(s,'journal-title'),doi=doi))
    works.sort(key=lambda x:x['year'] or '',reverse=True)
    data['orcid']=dict(updated=now,works=works)
except Exception as e: print('ORCID:',e)
try:
    url='https://api.openalex.org/authors/https://orcid.org/0000-0003-1698-5126'
    key=os.getenv('OPENALEX_API_KEY')
    if key: url+='?'+urllib.parse.urlencode({'api_key':key})
    a=get(url)
    if (a.get('orcid') or '').rstrip('/').split('/')[-1]!='0000-0003-1698-5126': raise ValueError('ORCID mismatch')
    data['openalex']=dict(updated=now,works=a['works_count'],citations=a['cited_by_count'],hindex=a['summary_stats']['h_index'],years=sorted(a['counts_by_year'],key=lambda x:x['year'],reverse=True))
except Exception as e: print('OpenAlex:',e)
if not data: raise SystemExit('No verified source available')
p.parent.mkdir(exist_ok=True)
p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
