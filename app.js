const $=id=>document.getElementById(id);
const online=location.hostname!=='127.0.0.1';
let token='',video=null,kind='video',active=false,pollTimer=null;
const notice=(message,error=false)=>{$('notice').textContent=message;$('notice').classList.toggle('error',error)};
async function api(endpoint,data){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),150000);
 try{
  const response=await fetch(endpoint,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json','X-App-Token':token}:{},body:data?JSON.stringify(data):undefined,signal:controller.signal});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'O pedido falhou.');return result;
 }catch(error){if(error.name==='AbortError')throw new Error('O servidor demorou para responder. Tente novamente.');if(error instanceof TypeError)throw new Error('O servidor local está desconectado. Execute Iniciar.cmd e recarregue a página.');throw error}finally{clearTimeout(timeout)}
}
function renderFormats(){
 const options=video.choices.filter(c=>c.type===kind);$('format').replaceChildren();
 for(const c of options){const option=document.createElement('option');option.value=c.id;option.textContent=c.label;$('format').append(option)}
 if(kind==='video'&&options.some(c=>c.id==='mp4-720'))$('format').value='mp4-720';
 $('videoTab').setAttribute('aria-pressed',kind==='video');$('audioTab').setAttribute('aria-pressed',kind==='audio');
 $('download').disabled=active||!options.length;
}
function lock(value){active=value;for(const id of ['url','analyze','download','videoTab','audioTab','format'])$(id).disabled=value}
$('search').addEventListener('submit',async e=>{
 e.preventDefault();if(online){$('online').hidden=false;notice('Abra a versão local para baixar vídeos.');return}if(active)return;lock(true);$('analyze').textContent='Buscando…';notice('Consultando formatos no YouTube…');$('result').hidden=true;
 try{
  if(!token)({token}=await api('/api/status'));
  video=await api('/api/info',{url:$('url').value.trim()});
  $('result').querySelector('.preview').hidden=false;$('result').querySelector('.videoDetails').hidden=false;
  $('title').textContent=video.title;$('channel').textContent=video.channel;
  $('thumbnail').src=video.thumbnail;
  const minutes=Math.floor(video.duration/60),seconds=String(Math.floor(video.duration%60)).padStart(2,'0');$('duration').textContent=minutes+':'+seconds;
  kind='video';$('result').hidden=false;$('progressArea').hidden=true;$('finished').hidden=true;
  notice('Escolha o formato e a qualidade para baixar.');
 }catch(error){notice(error.message,true)}finally{lock(false);$('analyze').textContent='Buscar vídeo →';if(video)renderFormats()}
});
for(const [id,type] of [['videoTab','video'],['audioTab','audio']])$(id).onclick=()=>{kind=type;renderFormats()};
async function poll(id){
 try{
  const job=await api('/api/jobs/'+id);$('progress').value=job.percent;$('percentage').textContent=Math.round(job.percent)+'%';$('progressText').textContent=job.message;
  if(job.state==='working'){pollTimer=setTimeout(()=>poll(id),900);return}
  lock(false);if(video)renderFormats();sessionStorage.removeItem('activeDownload');
  if(job.state==='done'){$('finished').hidden=false;$('save').href=job.file;$('save').setAttribute('download','');notice('Download concluído. O arquivo está salvo no seu PC.')}
  else notice(job.message,true);
 }catch(error){lock(false);notice(error.message,true);sessionStorage.removeItem('activeDownload')}
}
$('download').onclick=async()=>{
 if(active||!video)return;lock(true);$('progressArea').hidden=false;$('finished').hidden=true;$('progress').value=0;$('percentage').textContent='0%';$('progressText').textContent='Iniciando download…';
 try{const job=await api('/api/download',{key:video.key,format:$('format').value});sessionStorage.setItem('activeDownload',job.id);notice('Pode continuar usando o PC. O download está em andamento.');poll(job.id)}catch(error){lock(false);notice(error.message,true)}
};
$('theme').onclick=()=>{document.body.classList.toggle('dark');localStorage.setItem('theme',document.body.classList.contains('dark')?'dark':'light')};
if(localStorage.getItem('theme')==='dark')document.body.classList.add('dark');
if(online){$('online').hidden=false;notice('Prévia online · O download funciona no aplicativo local.');$('analyze').textContent='Como baixar →'}
else api('/api/status').then(result=>{
 token=result.token;notice('Tudo pronto. Cole um link para começar.');
 const id=sessionStorage.getItem('activeDownload');if(id){lock(true);$('result').hidden=false;$('result').querySelector('.preview').hidden=true;$('result').querySelector('.videoDetails').hidden=true;$('progressArea').hidden=false;poll(id).finally(()=>{if(video){$('result').querySelector('.preview').hidden=false;$('result').querySelector('.videoDetails').hidden=false}})}
}).catch(error=>notice(error.message,true));
