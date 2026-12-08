const A=require('./lib');const U='00000000-0000-0000-0000-0000000001';
const pages=(process.env.PAGES||'/,home;/social,social;/campus,campus;/you,you;/compose?kind=event,comp_event;/money,money;/settings,settings;/notifications,notifs;/friends,friends;/deals,deals;/org/'+U+'03,org;/market,market').split(';').map(x=>x.split(','));
const pre=process.env.PRE||'n';
(async()=>{for(const [u,n] of pages){try{const o=await A.open({path:u,wait:3300,dark:!!process.env.DARK});await o.p.screenshot({path:`${pre}_${n}.png`});
const e=o.errs.filter(e=>!/41[89]|406|Failed to load/.test(e));if(e.length)console.log(n,'ERR',e[0].slice(0,200));await o.b.close();}catch(x){console.log(n,'FAIL',String(x).slice(0,120));}}
require('child_process').execSync(`python3 -c "
from PIL import Image
import os
names='${pages.map(p=>p[1]).join(' ')}'.split()
for i in range(0,len(names),3):
    grp=names[i:i+3]
    o=Image.new('RGB',(390*len(grp)*${process.env.PAIR?2:1},844),'white')
    for j,n in enumerate(grp):
        if ${process.env.PAIR?1:0}:
            if os.path.exists('au_'+n+'.png'): o.paste(Image.open('au_'+n+'.png'),(780*j,0))
            o.paste(Image.open('${pre}_'+n+'.png'),(780*j+390,0))
        else: o.paste(Image.open('${pre}_'+n+'.png'),(390*j,0))
    o.save('${pre}_m%d.png'%(i//3))
"`);})();
