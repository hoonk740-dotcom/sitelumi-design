import sys,json,subprocess,time
from jobs import J
q='-q' in sys.argv
for k in [a for a in sys.argv[1:] if a!='-q'] or J:
    j=dict(J[k]); 
    if q: j['res']=[x//2 for x in j['res']]; j['spp']=24
    j['out']=f'/home/claude/w/r/{k}.png'; t=time.time(); r=subprocess.run(['python3','scene.py',json.dumps(j)],capture_output=True,text=True); print(k,round(time.time()-t),r.returncode,r.stderr[-600:] if r.returncode else '')
