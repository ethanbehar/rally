const pw=require('playwright');const chromium=process.env.ENGINE==='webkit'?pw.webkit:pw.chromium;const fs=require('fs');const path=require('path');const {spawn}=require('child_process');const http=require('http');
const PORT=process.env.PORT||4173;const REF='fvxtnzuaihvntkzqzkko';const ME='00000000-0000-0000-0000-00000000000a';
function b64(o){return Buffer.from(JSON.stringify(o)).toString('base64url');}
const exp=Math.floor(Date.now()/1000)+86400*30;
const jwt=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:ME,role:'authenticated',exp,email:'ethan@rpi.edu',aud:'authenticated'})+'.x';
const session={access_token:jwt,refresh_token:'r',expires_at:exp,expires_in:86400*30,token_type:'bearer',user:{id:ME,aud:'authenticated',role:'authenticated',email:'ethan@rpi.edu',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}};
function up(){return new Promise(r=>{http.get('http://localhost:'+PORT+'/',x=>{x.resume();r(true)}).on('error',()=>r(false))});}
async function ensure(){if(await up())return;const c=spawn('node',[path.join(__dirname,'..','..','app','checks','serve.js')],{detached:true,stdio:'ignore'});c.unref();for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,150));if(await up())return;}}
async function open(opts={}){await ensure();const fx=opts.fx||require('./fixtures.js');
 const b=await chromium.launch(process.env.PROXY?{proxy:{server:process.env.PROXY,bypass:'localhost,127.0.0.1'}}:{});const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:opts.dsf||1,hasTouch:true,isMobile:process.env.ENGINE!=='webkit',colorScheme:opts.dark?'dark':'light'});
 if(!process.env.NOAUTH)await ctx.addInitScript(([k,v])=>{try{localStorage.setItem(k,v)}catch(e){}},['sb-'+REF+'-auth-token',JSON.stringify(session)]);
if(process.env.KBFAKE)await ctx.addInitScript((h)=>{const ls={};const fake={height:h,offsetTop:0,width:390,addEventListener:(t,f)=>{(ls[t]=ls[t]||[]).push(f)},removeEventListener(){}};Object.defineProperty(window,'visualViewport',{value:fake,configurable:true});},Number(process.env.KBFAKE));
if(process.env.TAPVIEW)await ctx.addInitScript(()=>{try{localStorage.setItem('rally.tapview','1')}catch(e){}});
if(opts.dark)await ctx.addInitScript(()=>{try{localStorage.setItem('rally.theme','dark')}catch(e){}});
 if(process.env.COMMUNITY)await ctx.addInitScript(()=>{try{localStorage.setItem('rally.community','1')}catch(e){}});
 const p=await ctx.newPage();const errs=[],log=[];
 p.on('pageerror',e=>errs.push('PE '+e.message.slice(0,400)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,300))});
 const ph=fs.readFileSync(path.join(__dirname,'ph.jpg'));
 await p.route(/supabase\.co/,async r=>{const q=r.request();const u=new URL(q.url());const pth=u.pathname;
  const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'content-range'};
  if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:CORS});
  if(pth.startsWith('/storage/')&&q.method()==='POST')return r.fulfill({json:{Key:pth,Id:'x',path:pth},headers:CORS});
  if(pth.startsWith('/storage/'))return r.fulfill({body:ph,contentType:'image/jpeg',headers:CORS});
  if(pth.startsWith('/realtime/'))return r.abort();
  if(pth.startsWith('/auth/v1/user'))return r.fulfill({json:session.user,headers:CORS});
  if(pth.startsWith('/auth/'))return r.fulfill({json:session,headers:CORS});
  let body=null;try{body=q.postDataJSON()}catch(e){}
  const name=pth.replace('/rest/v1/','');const single=(q.headers()['accept']||'').includes('vnd.pgrst.object');
  let out=fx(name,u.searchParams,body,q.method(),single);
  log.push(q.method()+' '+name+' '+u.search.slice(0,160)+(single?' [single]':'')+(out===undefined?'  !!UNMOCKED':''));
  if(out===undefined)out=name.startsWith('rpc/')?null:(single?null:[]);
  if(single&&out===null)return r.fulfill({status:406,json:{code:'PGRST116',message:'no rows'},headers:CORS});
  return r.fulfill({json:out,headers:{...CORS,'content-range':'0-0/0'}});});
 await p.route(/tile\.openstreetmap|cdnjs|unpkg|fonts\.g/,r=>{const u=r.request().url();if(!process.env.MAPS||/fonts\.g|unpkg/.test(u))return r.abort();try{const body=require('child_process').execFileSync('curl',['-s','-L','--max-time','15','-A','Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1','-e','https://rallyu.app/',u],{maxBuffer:1e8});return r.fulfill({body,contentType:u.endsWith('.png')?'image/png':u.endsWith('.css')?'text/css':'application/javascript'});}catch(e){return r.abort();}});
 await p.goto('http://localhost:'+PORT+(opts.path||'/'));await p.waitForTimeout(opts.wait||1800);
 if(opts.noanim) await p.addStyleTag({content:'*{animation-duration:0s!important;transition-duration:0s!important}'});
 return {b,p,errs,log};}
module.exports={open,ME};
