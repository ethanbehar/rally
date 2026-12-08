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
    case 'rpc/quest_schedule_get': { const Q=(n,t,st)=>({id:id(950+n),title:t,cover_path:null,stops:st});
      return {every_days:14,min_active:50,paused:false,next_at:endOf(5),active:env('HOLD')?12:63,holding:env('HOLD')?'few':null,school:'RPI',
        queue:[Q(1,'Every pizza in Troy',6),Q(2,'Coffee crawl downtown',4),Q(3,'Hidden study spots',5)],drafts:[Q(4,'Riverfront walk',3)],
        released:[{id:id(960),title:'First week on campus',released_at:iso(-12*D),by_hand:true}]}; }
  }
  return undefined;
};
