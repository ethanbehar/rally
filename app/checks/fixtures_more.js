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
const c4='.......'+'.......'+'.......'+'...2...'+'..21...'+'.1121..';
const games={g1:{id:'g1',kind:'connect4',board:c4,turn:ME,winner:null,loser:null,draw:false,stake:null,finished:false,started_by:maya.id,moves:7,players:[{...maya,run:null},{...me,run:null}],going:0},
  g2:{id:'g2',kind:'tictactoe',board:'1.2.1...2',turn:jordan.id,winner:null,loser:null,draw:false,stake:null,finished:false,started_by:ME,moves:4,players:[{...me,run:null},{...jordan,run:null}],going:0},
  g3:{id:'g3',kind:'goose',board:'',turn:null,winner:jordan.id,loser:maya.id,draw:false,stake:'buys the first round of fries',finished:!!process.env.GOOSEDONE,started_by:ME,moves:3,players:[{...me,run:64,ride:'rocket'},{...jordan,run:88,ride:'boat'},{...maya,run:23,ride:null}],going:4}};
module.exports=function(name,qs,body){
  if(name==='messages'&&env('GAMES')&&(qs.get('thread_id')||'')==='eq.'+id(402)&&qs.get('limit')!=='1'&&!(qs.get('select')||'').includes('pinned')){
    return (process.env.GAMES==='c4'?['g2','g1']:['g1','g2','g3']).map((g,k)=>({id:'gm'+k,thread_id:id(402),sender_id:[maya.id,ME,ME][k],kind:'share',body:'started a game',image_path:null,meta:{type:'game',game_id:g,v:1},created_at:iso((-30+k*10)*60e3),deleted_at:null,reply_to:null,reactions:[]}));
  }
  switch(name){
    case 'rpc/people_find': return (body?.q||'').length<2?[]:[{id:id(31),full_name:'Mason Reed',avatar_path:null,class_year:2028,major:'mechanical engineering',friend:false},{id:id(32),full_name:'Mia Torres',avatar_path:null,class_year:2027,major:'biology',friend:false}];
    case 'rpc/org_hours_list': case 'rpc/my_org_hours': { const mon=new Date();mon.setDate(mon.getDate()-((mon.getDay()+6)%7));const ymd=(d)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const plus=(k)=>{const d=new Date(mon);d.setDate(d.getDate()+k);return ymd(d);};
      return [{id:'h1',org_id:id(103),title:'tuning hours',kind:'varies',place:'the ski shed',days:null,starts:null,ends:null,note:'bring your own wax',until:null,updated_at:iso(-D),weeks:[{week_of:plus(0),none:false,times:[{date:plus(1),starts:'19:00',ends:'21:00'},{date:plus(5),starts:'10:00',ends:'13:00'}]},{week_of:plus(7),none:true,times:[]}],org:{id:id(103),name:'Ski Club',logo_path:null,color:null}},
        {id:'h2',org_id:id(103),title:'open gear room',kind:'weekly',place:'Armory 2nd floor',days:[2,4],starts:'12:00',ends:'14:00',note:null,until:null,updated_at:iso(-D),weeks:[],org:{id:id(103),name:'Ski Club',logo_path:null,color:null}}]; }
    case 'rpc/events_board': return {month:'december',people:[{...maya,ride:'bike',n:6,rank:1,me:false},{...jordan,ride:null,n:4,rank:2,me:false},{...me,ride:'rocket',n:3,rank:3,me:true},{...alex,ride:'boat',n:1,rank:4,me:false}]};
    case 'rpc/drop_friends_answered': return [{user_id:maya.id,full_name:maya.full_name,avatar_path:maya.avatar_path},{user_id:jordan.id,full_name:jordan.full_name,avatar_path:jordan.avatar_path}];
    case 'rpc/friends_elsewhere': return env('ELSEWHERE')?2:0;
    case 'rpc/mod_find_people': return (body?.q||'').length<2?[]:[{id:maya.id,full_name:maya.full_name,avatar_path:maya.avatar_path,class_year:2027,joined:iso(-40*D),suspended:false,suspended_reason:null,email:null,reports:1,orgs:3},{id:alex.id,full_name:alex.full_name,avatar_path:alex.avatar_path,class_year:2028,joined:iso(-9*D),suspended:true,suspended_reason:'spam in the class chat',email:null,reports:0,orgs:0}];
    case 'rpc/game_get': return games[body?.g]??null;
    case 'rpc/games_my_turn': return [id(402)];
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
