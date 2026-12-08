// static server for the exported app with Vercel-style clean URLs and rewrites
const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..','dist');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.ico':'image/x-icon','.ttf':'font/ttf','.svg':'image/svg+xml'};
const dyn=['e','u','event','org','task','chat','post','service','flyer','vote','organize','visit'];
http.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);let f=path.join(root,u);
 const tryf=[f,f+'.html',path.join(f,'index.html')];
 const seg=u.split('/').filter(Boolean);
 if(seg.length>=2){const d=seg.slice(0,-1).join('/');tryf.push(path.join(root,d,'[id].html'),path.join(root,d,'[school].html'),path.join(root,d,'[code].html'));}
 if(seg.length===1||seg.length===0){tryf.push(path.join(root,'(tabs)',(seg[0]||'index')+'.html'));}
 tryf.push(path.join(root,'index.html'));
 for(const t of tryf){if(fs.existsSync(t)&&fs.statSync(t).isFile()){s.writeHead(200,{'content-type':types[path.extname(t)]||'application/octet-stream'});return fs.createReadStream(t).pipe(s);}}
 s.writeHead(404);s.end();}).listen(process.env.PORT||4173,()=>console.log('up'));
