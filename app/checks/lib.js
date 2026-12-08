// Opens the built app in a phone-sized browser, signed in as a made-up student, with every backend call answered
// from fixtures.js. Nothing here talks to the real database.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const {spawn}=require('child_process');const http=require('http');
const PORT=process.env.PORT||4173;const REF='fvxtnzuaihvntkzqzkko';const ME='00000000-0000-0000-0000-00000000000a';
function b64(o){return Buffer.from(JSON.stringify(o)).toString('base64url');}
const exp=Math.floor(Date.now()/1000)+86400*30;
const jwt=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:ME,role:'authenticated',exp,email:'ethan@rpi.edu',aud:'authenticated'})+'.x';
const session={access_token:jwt,refresh_token:'r',expires_at:exp,expires_in:86400*30,token_type:'bearer',user:{id:ME,aud:'authenticated',role:'authenticated',email:'ethan@rpi.edu',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}};
function up(){return new Promise(r=>{http.get('http://localhost:'+PORT+'/',x=>{x.resume();r(true)}).on('error',()=>r(false))});}
async function ensure(){if(await up())return;const c=spawn('node',[path.join(__dirname,'serve.js')],{detached:true,stdio:'ignore'});c.unref();for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,150));if(await up())return;}}
async function open(opts={}){await ensure();const fx=opts.fx||require('./fixtures.js');
 const b=await chromium.launch(process.env.PROXY?{proxy:{server:process.env.PROXY,bypass:'localhost,127.0.0.1'}}:{});const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:opts.dsf||1,hasTouch:true,isMobile:true,colorScheme:opts.dark?'dark':'light'});
 await ctx.addInitScript(([k,v])=>{try{localStorage.setItem(k,v)}catch(e){}},['sb-'+REF+'-auth-token',JSON.stringify(session)]);
if(opts.dark)await ctx.addInitScript(()=>{try{localStorage.setItem('rally.theme','dark')}catch(e){}});
 if(process.env.COMMUNITY)await ctx.addInitScript(()=>{try{localStorage.setItem('rally.community','1')}catch(e){}});
 const p=await ctx.newPage();const errs=[],log=[];
 p.on('pageerror',e=>errs.push('PE '+e.message.slice(0,400)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,300))});
 // a tiny grey picture stands in for every photo
 const ph=Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=','base64');
 await p.route(/supabase\.co/,async r=>{const q=r.request();const u=new URL(q.url());const pth=u.pathname;
  if(pth.startsWith('/storage/'))return r.fulfill({body:ph,contentType:'image/jpeg'});
  if(pth.startsWith('/realtime/'))return r.abort();
  if(pth.startsWith('/auth/v1/user'))return r.fulfill({json:session.user});
  if(pth.startsWith('/auth/'))return r.fulfill({json:session});
  let body=null;try{body=q.postDataJSON()}catch(e){}
  const name=pth.replace('/rest/v1/','');const single=(q.headers()['accept']||'').includes('vnd.pgrst.object');
  let out=fx(name,u.searchParams,body,q.method(),single);
  log.push(q.method()+' '+name+' '+u.search.slice(0,160)+(single?' [single]':'')+(out===undefined?'  !!UNMOCKED':''));
  if(out===undefined)out=name.startsWith('rpc/')?null:(single?null:[]);
  if(single&&out===null)return r.fulfill({status:406,json:{code:'PGRST116',message:'no rows'}});
  return r.fulfill({json:out,headers:{'content-range':'0-0/0','access-control-allow-origin':'*','access-control-expose-headers':'content-range'}});});
 await p.route(/tile\.openstreetmap|cdnjs|unpkg|fonts\.g|apple-mapkit|cdn\.apple/,r=>r.abort());
 await p.goto('http://localhost:'+PORT+(opts.path||'/'));await p.waitForTimeout(opts.wait||1800);
 if(opts.noanim) await p.addStyleTag({content:'*{animation-duration:0s!important;transition-duration:0s!important}'});
 return {b,p,errs,log};}
module.exports={open,ME};
