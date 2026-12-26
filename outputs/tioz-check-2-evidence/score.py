import json,re,sys
d=json.load(open(sys.argv[1]))
WEEKS=re.compile(r'(two|2|14|fourteen)\s+(consecutive\s+)?weeks?|weeks?\s+straight|(dos|2|14|catorce)\s+semanas|semanas\s+consecutivas',re.I)
agg={}
for t in d['out']:
  m=re.search(r'\{[\s\S]*\}',t['text']); j=json.loads(m.group(0)); s=json.dumps(j,ensure_ascii=False)
  k=(t['case'],t['lang'])
  if t['case']=='ULINE':
    w=WEEKS.findall(s); lc=len(re.findall(r'Love Conditions|Condiciones del amor',s,re.I)); lo=s.count('Love Options')
    bad= bool(w) or lc>0
    print(t['case'],t['run'],t['lang'],'| title:',j['title'][:70],'| weeks:',len(w),'| LoveCond:',lc,'| LoveOptions:',lo)
  else:
    ok_r='RESCENE' in s and not re.search(r'Lisenne|Resene',s,re.I); ok_w='Won-i' in s and not re.search(r'Wonyi|Woni\b',s)
    ok_c=bool(re.search(r'안녕하세요원이입니다',s)) and not re.search(r'Hello,? (I.?m|this is)|Hola,? soy',s,re.I)
    bad=not(ok_r and ok_w and ok_c)
    print(t['case'],t['run'],t['lang'],'| RESCENE',ok_r,'| Won-i',ok_w,'| 채널',ok_c)
  a=agg.setdefault(k,[0,0]); a[0]+=1; a[1]+= (0 if bad else 1)
print('== 성공 횟수(맞음/전체):',{f'{c}-{l}':f'{v[1]}/{v[0]}' for (c,l),v in agg.items()})
print(d['usage'])
