import http from 'node:http';
import {spawn, execFileSync} from 'node:child_process';
import {readFile, mkdir, readdir, stat} from 'node:fs/promises';
import {createReadStream, existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID, randomBytes} from 'node:crypto';

const root=path.dirname(fileURLToPath(import.meta.url));
const storage=path.join(root,'downloads');
const publicDir=existsSync(path.join(root,'public','index.html'))?path.join(root,'public'):root;
export function normalizeUrl(value){
  let u;try{u=new URL(value)}catch{throw new Error('Cole um link válido do YouTube.')}
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port)throw new Error('Use um link público do YouTube.');
  const host=u.hostname.toLowerCase();
  if(!['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(host))throw new Error('Somente links do YouTube são aceitos.');
  const id=host==='youtu.be'?u.pathname.slice(1).split('/')[0]:u.pathname==='/watch'?u.searchParams.get('v'):/^\/(shorts|embed|live)\//.test(u.pathname)?u.pathname.split('/')[2]:null;
  if(!id||!/^[-\w]{11}$/.test(id))throw new Error('O link precisa apontar para um vídeo específico.');
  return 'https://www.youtube.com/watch?v='+id;
}
function locate(name){
  const override=process.env[name==='yt-dlp'?'YTDLP_PATH':'FFMPEG_PATH'];
  if(override)return override;
  if(name==='yt-dlp'&&existsSync(path.join(root,'tools','yt-dlp.exe')))return path.join(root,'tools','yt-dlp.exe');
  if(process.platform!=='win32')return execFileSync('which',[name],{encoding:'utf8'}).trim();
  return execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',`(Get-Command '${name}' -ErrorAction Stop).Source`],{encoding:'utf8',windowsHide:true}).trim();
}
export async function startServer(){
  const ytdlp=locate('yt-dlp'),ffmpeg=locate('ffmpeg');
  const common=['--ignore-config','--no-playlist','--no-plugin-dirs','--js-runtimes','node:'+process.execPath,'--ffmpeg-location',path.dirname(ffmpeg),'--socket-timeout','20','--retries','2','--extractor-retries','1','--color','never'];
  const jobs=new Map(),infos=new Map(),children=new Set();
  const token=randomBytes(24).toString('hex');
  let inspecting=false;
  await mkdir(storage,{recursive:true});
  function run(args,{onLine,timeout=120000}={}){
    return new Promise((resolve,reject)=>{
      const child=spawn(ytdlp,[...common,...args],{windowsHide:true,shell:false,cwd:root});
      children.add(child);
      let stdout='',stderr='',buffer='',timedOut=false;
      const timer=setTimeout(()=>{timedOut=true;child.kill()},timeout);
      child.stdout.on('data',chunk=>{
        const text=chunk.toString();stdout=(stdout+text).slice(-12_000_000);
        buffer+=text;const lines=buffer.split(/\r?\n/);buffer=lines.pop();for(const line of lines)onLine?.(line);
      });
      child.stderr.on('data',chunk=>{stderr=(stderr+chunk.toString()).slice(-6000)});
      child.on('error',error=>{clearTimeout(timer);children.delete(child);reject(error)});
      child.on('close',code=>{clearTimeout(timer);children.delete(child);if(buffer)onLine?.(buffer);
        if(code===0)resolve(stdout);else reject(new Error(timedOut?'O YouTube demorou para responder. Tente novamente.':stderr||'O download foi interrompido.'));
      });
    });
  }
  function publicJob(job){const {directory,file,...info}=job;return {...info,file:job.state==='done'?'/files/'+job.id:undefined}}
  function cleanError(error){
    const text=error.message||String(error);
    if(/not a bot|sign in|confirm.*bot/i.test(text))return 'O YouTube solicitou verificação de acesso nesta conexão. Tente novamente mais tarde. Nenhuma conta foi conectada.';
    if(/private|unavailable|removed|members.only|age.restrict|not available/i.test(text))return 'O vídeo está indisponível ou exige acesso restrito. Escolha um vídeo público.';
    if(/requested format is not available/i.test(text))return 'Esta qualidade não está disponível. Escolha outra opção.';
    return text.replace(/\x1b\[[0-9;]*m/g,'').split(/\r?\n/).filter(Boolean).slice(-2).join(' ').slice(0,600);
  }
  function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
  async function body(req){let text='';for await(const chunk of req){text+=chunk;if(text.length>8192)throw new Error('Pedido muito grande.')}try{return JSON.parse(text)}catch{throw new Error('Pedido inválido.')}}
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' https://i.ytimg.com https://i9.ytimg.com; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const origin='http://127.0.0.1:'+server.address().port;
    if(req.headers.host!==new URL(origin).host){json(res,403,{error:'Host não permitido.'});return}
    if(req.headers.origin&&req.headers.origin!==origin){json(res,403,{error:'Origem não permitida.'});return}
    try{
      const url=new URL(req.url,origin);
      if(req.method==='GET'&&url.pathname==='/api/status'){json(res,200,{token,ready:true});return}
      if(req.method==='POST'){
        if(req.headers['x-app-token']!==token){json(res,403,{error:'Recarregue a página para continuar.'});return}
        const data=await body(req);
        if(url.pathname==='/api/info'){
          const videoUrl=normalizeUrl(data.url);
          if(inspecting){json(res,409,{error:'Aguarde a consulta atual terminar.'});return}
          inspecting=true;
          let info;try{info=JSON.parse(await run(['--skip-download','--dump-single-json',videoUrl]))}finally{inspecting=false}
          if(info.is_live||info.live_status==='is_upcoming')throw new Error('Escolha um vídeo gravado. Transmissões ao vivo não são suportadas.');
          const formats=info.formats||[];
          const maxHeight=Math.max(0,...formats.filter(f=>f.vcodec&&f.vcodec!=='none'&&!f.has_drm).map(f=>f.height||0));
          const caps=[360,720,1080,2160].filter(h=>h<=maxHeight);
          if(maxHeight>0&&!caps.length)caps.push(360);
          const choices=caps.map(h=>({id:'mp4-'+h,label:'MP4 · até '+h+'p',type:'video'}));
          if(formats.some(f=>f.acodec&&f.acodec!=='none'))choices.push({id:'mp3-128',label:'MP3 · 128 kbps',type:'audio'},{id:'mp3-192',label:'MP3 · 192 kbps',type:'audio'});
          if(!choices.length)throw new Error('Nenhum formato disponível para este vídeo.');
          const key=randomUUID(),record={key,url:videoUrl,title:info.title||info.id,channel:info.channel||info.uploader||'YouTube',duration:info.duration||0,thumbnail:'https://i.ytimg.com/vi/'+info.id+'/hqdefault.jpg',choices};
          infos.set(key,record);if(infos.size>40)infos.delete(infos.keys().next().value);
          json(res,200,record);return;
        }
        if(url.pathname==='/api/download'){
          const info=infos.get(data.key);if(!info)throw new Error('Consulte o vídeo novamente.');
          if(!info.choices.some(c=>c.id===data.format))throw new Error('Escolha um formato válido.');
          if([...jobs.values()].some(j=>j.state==='working')){json(res,409,{error:'Aguarde o download atual terminar.'});return}
          const id=randomUUID(),directory=path.join(storage,id);
          await mkdir(directory);
          const job={id,directory,title:info.title,format:data.format,state:'working',percent:0,message:'Conectando ao YouTube…',created:Date.now()};jobs.set(id,job);
          const [kind,quality]=data.format.split('-');
          const formatArgs=kind==='mp3'?['-f','bestaudio/best','-x','--audio-format','mp3','--audio-quality',quality+'K']:['-f',`bv*[height<=${quality}][ext=mp4][vcodec^=avc]+ba[ext=m4a]/b[height<=${quality}][ext=mp4]/bv*[height<=${quality}][ext=mp4]+ba[ext=m4a]/b[height<=${quality}]`,'--merge-output-format','mp4','--recode-video','mp4'];
          run(['--newline','--progress','--progress-template','download:PROGRESS|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s','--print','after_move:FILE|%(filepath)s','--no-simulate','--windows-filenames','--trim-filenames','140','--max-filesize','4G','-o',path.join(directory,'%(title).100s [%(id)s].%(ext)s'),...formatArgs,info.url],{timeout:60*60*1000,onLine:line=>{
            if(line.startsWith('PROGRESS|')){const [,percent,speed,eta]=line.split('|');job.percent=Math.min(99,parseFloat(percent)||0);job.message=job.percent>=99?'Finalizando o arquivo…':`Baixando · ${speed.trim()} · ${eta.trim()} restantes`}
            if(line.startsWith('FILE|'))job.file=line.slice(5).trim();
          }}).then(async()=>{
            if(!job.file){const files=await readdir(directory);job.file=files.filter(f=>/\.(mp4|mp3)$/i.test(f)).map(f=>path.join(directory,f))[0]}
            if(!job.file||path.dirname(path.resolve(job.file))!==directory||!(await stat(job.file)).size)throw new Error('O arquivo final não foi encontrado.');
            job.state='done';job.percent=100;job.message='Arquivo salvo no seu PC.';
          }).catch(error=>{job.state='error';job.message=cleanError(error);console.error('Download',id,job.message)});
          if(jobs.size>60){const old=[...jobs.values()].find(j=>j.state!=='working');if(old)jobs.delete(old.id)}
          json(res,202,publicJob(job));return;
        }
      }
      if(req.method==='GET'&&url.pathname.startsWith('/api/jobs/')){
        const job=jobs.get(url.pathname.split('/').pop());json(res,job?200:404,job?publicJob(job):{error:'Download não encontrado.'});return;
      }
      if(req.method==='GET'&&url.pathname.startsWith('/files/')){
        const job=jobs.get(url.pathname.split('/').pop());if(!job||job.state!=='done'){json(res,404,{error:'Arquivo indisponível.'});return}
        const details=await stat(job.file);res.writeHead(200,{'Content-Type':job.file.endsWith('.mp3')?'audio/mpeg':'video/mp4','Content-Length':details.size,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(path.basename(job.file))});
        const stream=createReadStream(job.file);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);return;
      }
      const pages={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
      if(req.method==='GET'&&pages[url.pathname]){const [name,type]=pages[url.pathname];res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(await readFile(path.join(publicDir,name)));return}
      json(res,404,{error:'Página não encontrada.'});
    }catch(error){console.error(cleanError(error));if(!res.headersSent)json(res,400,{error:cleanError(error)});else res.destroy()}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(Number(process.env.PORT||8787),'127.0.0.1',resolve)});
  console.log('VideoLocal disponível em http://127.0.0.1:'+server.address().port);console.log('Arquivos salvos em '+storage);
  function shutdown(){for(const child of children)child.kill();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),1500).unref()}
  process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
  return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))startServer().catch(error=>{console.error('Não foi possível iniciar. Verifique Node.js, yt-dlp e FFmpeg.\n'+error.message);process.exitCode=1});
