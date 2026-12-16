import json
W='/home/claude/w/shots/'
J={}
J['cover']=dict(res=[1600,900],bg='#d9d6d0',cam=[0,-30,36],tgt=[0.5,.3,0],lens=62,objs=[
 ['phone',W+'interior.png',[4.6,.6,0],[0,0,-14]],
 ['card',W+'c_b1.png',[-4.9,4.5,0],[0,0,4]],['card',W+'c_f1.png',[-5.9,1.7,.05],[0,0,-6]],
 ['card',W+'c_f2.png',[14.2,3.6,0],[0,0,-22]]])
J['self']=dict(res=[900,900],bg='#e9e4dc',cam=[0,-16,36],tgt=[0,-.2,0],lens=88,objs=[['phone',W+'cafe.png',[0,0,0],[0,0,-11]]])
J['full']=dict(res=[900,900],bg='#33363b',cam=[0,-18,38],tgt=[1.3,-.2,0],lens=82,objs=[['phone',W+'realtor.png',[-2.6,.3,0],[0,0,8]],['card',W+'c_f2.png',[5.2,-2.2,0],[0,0,-16]],['card',W+'c_m1.png',[5.6,3.6,0],[0,0,-4]]])
J['partner']=dict(res=[1200,900],bg='#cfd3d1',cam=[-3,-24,20],tgt=[0,-.2,.3],lens=74,fstop=5.6,objs=[['card',W+'c_b1.png',[0+.03*i*(-1)**i,0,.037*i],[0,0,-18+.5*(-1)**i]] for i in range(16)]+[['card',W+'c_f1.png',[-.1,-.1,.6],[0,0,-15]],['card',W+'c_f3.png',[-9.4,3.2,0],[0,0,14]],['card',W+'c_f2.png',[9.2,4.4,0],[0,0,-30]]])
cols=dict(interior='#1f4d3f',cafe='#cdb9a3',realtor='#c9d3e6',hair='#d8d8d6',insure='#e3c9c4',academy='#bcd6dd')
for k,v in cols.items(): J['g_'+k]=dict(res=[900,900],bg=v,cam=[0,-13,41],tgt=[0,0,0],lens=92,objs=[['phone',W+k+'.png',[0,0,0],[0,0,0]]])

J['og']=dict(J['cover'],res=[1200,630],lens=58)
for j in J.values(): j.setdefault('spp',72)
