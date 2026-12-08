// Sample answers for server functions added after December 7, shared by the smoke test (checks/fixtures.js) and the
// screenshot harness (tools/appshot/fixtures.js). Return undefined for anything not handled here.
const ME='00000000-0000-0000-0000-00000000000a';
const id=(n)=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const now=Date.now(),H=3600e3,D=86400e3;const iso=(ms)=>new Date(now+ms).toISOString();
const endOf=(days)=>{const d=new Date();d.setDate(d.getDate()+days);d.setHours(23,59,0,0);return d.toISOString();};
const P=(n,name)=>({id:id(n),full_name:name,avatar_path:'p'+n+'.jpg'});
const maya=P(21,'Maya Rao'),jordan=P(22,'Jordan Lee'),alex=P(23,'Alex Park'),me={id:ME,full_name:'Jamie Rivera',avatar_path:'me.jpg'};
const env=(k)=>!!process.env[k];
const asks=()=>env('NOASKS')?[]:[
  {id:'ask1',thread_id:id(402),message_id:id(5004),ends_at:endOf(1),created_at:iso(-3*H),nudged_at:null,body:'check in tonight with your progress on the costumes',asker:maya,mine:false,my_answer:null,need_me:true,
   answered:[{...jordan,answer:'done'}],waiting:[me,alex],thread_name:'costume crew'},
  {id:'ask2',thread_id:id(402),message_id:id(5003),ends_at:endOf(3),created_at:iso(-1*H),nudged_at:null,body:'can everyone send their size by friday?',asker:me,mine:true,my_answer:null,need_me:false,
   answered:[{...jordan,answer:'done'},{...maya,answer:'cant'}],waiting:[alex],thread_name:'costume crew'},
];
module.exports=function(name,qs,body){
  switch(name){
    case 'rpc/thread_asks': return asks().filter(a=>a.thread_id===body?.t);
    case 'rpc/asks_waiting': return asks().filter(a=>a.need_me);
    case 'rpc/thread_catchup': return env('NOASKS')?{messages:3,asks:0}:{messages:47,asks:1};
    case 'rpc/ask_make': return 'ask3';
    case 'rpc/ask_answer': case 'rpc/ask_end': return null;
    case 'rpc/ask_nudge': return 1;
    case 'rpc/hunt_now': return env('NOHUNT')?null:{id:'h1',title:'spring egg hunt',prize:'a $50 gift card to the bookstore',blurb:'eight golden eggs, all outdoors or in the union',ends_at:endOf(12),total:8,found:[1,2,5],hunters:41,done:false,place:null,won:false,i_won:false,winner_name:null,team:false};
    case 'rpc/hunt_scan': return env('WIN')?{ok:true,first:true,piece:8,mine:8,total:8,found:[1,2,3,4,5,6,7,8],title:'spring egg hunt',prize:'a $50 gift card to the bookstore',done:true,place:1,i_won:true,winner_name:'Jamie',team:false}
      :env('SECOND')?{ok:true,first:true,piece:8,mine:8,total:8,found:[1,2,3,4,5,6,7,8],title:'spring egg hunt',prize:'a $50 gift card to the bookstore',done:true,place:4,i_won:false,winner_name:'Maya',team:false}
      :{ok:true,first:true,piece:4,mine:4,total:8,found:[1,2,4,5],title:'spring egg hunt',prize:'a $50 gift card to the bookstore',done:false,place:null,i_won:false,winner_name:null,team:false};
    case 'rpc/hunt_admin_list': return [{id:'h1',title:'spring egg hunt',prize:'a $50 gift card to the bookstore',blurb:null,starts_at:iso(-2*D),ends_at:endOf(12),live:true,won_at:null,winner_id:null,winner_name:null,hunters:41,
      eggs:[1,2,3,4].map(n=>({id:'e'+n,code:'Kq7xT2mPa'+n,label:['under the union stairs','library 2nd floor windows','86 field bleachers','by the chapel doors'][n-1],position:n,finds:[23,17,9,4][n-1]}))}];
    case 'rpc/hunt_standings': return [{user_id:maya.id,full_name:maya.full_name,avatar_path:maya.avatar_path,n:6,last_at:iso(-H),done:false,place:null,winner:false},{user_id:jordan.id,full_name:jordan.full_name,avatar_path:jordan.avatar_path,n:4,last_at:iso(-3*H),done:false,place:null,winner:false}];
    case 'rpc/founding_members': return {school:'RPI',cap:35,people:[maya,jordan,me,alex].map((p,i)=>({...p,n:i+1,me:p.id===ME}))};
    case 'rpc/founding_admin_list': return {school:'RPI',cap:35,auto:25,people:[maya,jordan,me,alex].map((p,i)=>({...p,at:iso(-(20-i)*D),how:i===2?'hand':'auto',by:i===2?'Ethan Behar':null,gone:false}))};
    case 'rpc/org_welcome_get': return env('WELCOME')?{note:'welcome! first climb is thursday at 7, shoes are in the bin by the door. ask anyone in a red shirt for help.',org:'Climbing Club',by:'Maya Rao',by_id:maya.id}:null;
    case 'rpc/org_welcome_note': return 'first climb is thursday at 7, shoes are in the bin by the door';
    case 'rpc/quest_schedule_get': { const Q=(n,t,st)=>({id:id(950+n),title:t,cover_path:null,stops:st});
      return {every_days:14,min_active:50,paused:false,next_at:endOf(5),active:env('HOLD')?12:63,holding:env('HOLD')?'few':null,school:'RPI',
        queue:[Q(1,'Every pizza in Troy',6),Q(2,'Coffee crawl downtown',4),Q(3,'Hidden study spots',5)],drafts:[Q(4,'Riverfront walk',3)],
        released:[{id:id(960),title:'First week on campus',released_at:iso(-12*D),by_hand:true}]}; }
  }
  return undefined;
};
