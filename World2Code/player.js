'use strict';
const $=id=>document.getElementById(id), library=window.REPLAYS;
const params=new URLSearchParams(location.search);
const embedId=params.get('embed');
const embed=Object.hasOwn(library,embedId)?embedId:null;
if(embed)document.body.classList.add('embed',library[embed].pair?'pair-embed':'demo-embed');
const forms={
 play:'<path d="M5 3 21 12 5 21Z" fill="currentColor" stroke="none"/>',
 pause:'<path d="M5 4H10V20H5ZM14 4H19V20H14Z" fill="currentColor" stroke="none"/>',
 expand:'<path d="M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15"/>',
 restore:'<path d="M9 3V9H3M21 9H15V3M15 21V15H21M3 15H9V21"/>',
 split:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 2V22M8 12H5M19 12H16"/>',
 film:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M9 4V20M15 4V20"/>',
 zoom:'<path d="M9 15 3 21M3 15V21H9M15 9 21 3M15 3H21V9"/>',
 exit:'<path d="M3 21 9 15M3 15H9V21M21 3 15 9M21 9H15V3"/>'
};
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+forms[name]+'</svg>';
function button(name,label,ic){
 return '<button type="button" class="icon '+name+'" title="'+label+'" aria-label="'+label+'">'+icon(ic)+'</button>';
}
function video(asset,role,loop=false){
 const miniature=asset.startsWith('worlds/'),path=miniature?asset:'media/'+asset,version=miniature?'?v=4':'';
 return '<video data-role="'+role+'" preload="metadata" muted playsinline disablepictureinpicture '+(loop?'loop ':'')+'poster="'+path+'.jpg'+version+'" src="'+path+'.mp4'+version+'"></video>';
}
function pane(role,label,asset,material='',overlay=''){
 const name=material?label+' · '+material:label;
 const tag=material?'<span>'+material+'</span>':'';
 return '<div class="pane '+role+'" data-name="'+name+'"><div class="paneHead"><strong>'+label+'</strong>'+tag+button('zoom','Enlarge '+name,'zoom')+'</div><div class="screen">'+video(asset,role,role==='source')+'</div>'+overlay+'</div>';
}
const dpad=['W','A','S','D'];
// Keep recorded actions and raw inputs intact. Only direction labels use
// the controlled subject's basis. Key navigation follows those same labels.
function displaySpans(d){
 return d.bodyDirections
  ? d.spans.filter(([, , key])=>!dpad.includes(key)).concat(d.bodyDirections)
  : d.spans;
}
const fmt=n=>String(Math.floor(n/60))+':'+String(Math.floor(n%60)).padStart(2,'0');
function keyHTML(code,label,active){
 let message=active?'Jump to next '+(label||code)+' highlight':'No '+code+' highlight in this recording';
 return '<button class="key" type="button" title="'+message+'" aria-label="'+message+'" data-key="'+code+'" '+(active?'':'disabled')+'><kbd>'+code+'</kbd>'+(label||'')+'</button>';
}
// Comparisons share a timeline. Each pane has its own measurements.
function conditionAsset(d,index){
 return d.source+String.fromCharCode(65+index);
}
function comparisonOverlay(d,index){
 const spans=displaySpans(d),active=k=>spans.some(s=>s[2]===k);
 const pad=dpad.map(k=>keyHTML(k,null,active(k))).join('');
 const actions=d.actions.map(a=>keyHTML(a.key,a.name,active(a.key))).join('');
 const meters=d.metrics.map((m,j)=>{
  if(j%d.pair.length!==index)return '';
  const label=m.label.replace(d.pair[index],'').trim()||({'cm':'Offset','m':'Path','km/h':'Speed'}[m.unit]||m.label);
  return '<div class="meter" data-index="'+j+'"><span>'+label[0].toUpperCase()+label.slice(1)+'</span><b></b></div>';
 }).join('');
 const stage='<span class="stageText" data-pane="'+index+'"></span>';
 const controls=d.spans.length?'<div class="pad" aria-label="Directions relative to the controlled subject">'+pad+'</div>'+
  '<div class="keys">'+actions+stage+'</div>':stage;
 return '<div class="panelInputs">'+controls+'</div><div class="metrics">'+meters+'</div>';
}
const prefersStill=matchMedia('(prefers-reduced-motion: reduce)').matches;
const viewers=[];
class Player{
 constructor(root,paired){
  this.root=root;this.paired=paired;this.playing=false;this.wanted=!prefersStill;this.visible=false;this.speed=1;
  viewers.push(this);
  const observer=new IntersectionObserver(entries=>{
   for(const e of entries){
    this.visible=e.isIntersecting&&e.intersectionRatio>.12;
    if(!this.visible)this.pause(false);
    else if(this.wanted&&!document.hidden)this.start(false);
   }
  },{threshold:[0,.13,.5]});
  observer.observe(root);
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden)this.pause(false);
   else if(this.visible&&this.wanted)this.start(false);
  });
  document.addEventListener('fullscreenchange',()=>this.fullIcon());
 }
 load(id,variant='render',at=0){
  this.pause(false);
  const mini=variant==='miniature',d=this.d=mini?window.MINIATURES[id]:library[id],p=this.paired,el=this.root;
  this.shownSpans=p?displaySpans(d):d.spans;
  this.sourceOffset=0;
  this.observer?.disconnect();
  this.variant=variant;this.focus=null;this.wiping=false;
  delete el.dataset.focus;delete el.dataset.wipe;
  el.classList.toggle('paired',p);
  this.end=d.duration;
  const asset=mini?'worlds/'+id:id;
  const hasReference=!p&&!mini;
  const part=p?d.pair.map((name,i)=>pane(i?'variation':'baseline',variant==='render'?'Render':'Proxy',conditionAsset(d,i)+'-'+variant,name,comparisonOverlay(d,i))).join(''):
       pane('proxy','Proxy',asset+'-proxy')+pane('render','Render',asset+(mini?'-film':'-render'));
  const times=mini?d.cues.slice(1).map(c=>c.at):d.marks||d.spans.filter(([,,k])=>!dpad.includes(k)).map(s=>s[0]/d.hz);
  const marks=[...new Set(times)].map(t=>'<b style="left:'+t/d.duration*100+'%"></b>').join('');
  el.innerHTML='<div class="shots">'+(hasReference?pane('source','Input Video',(d.inputSource||d.source)+'-source'):'')+part+'</div>'+
  '<div class="bar">'+button('play','Play','play')+
  '<div class="time"><b>0:00</b><span class="duration"> / '+fmt(d.duration)+'</span></div>'+
  '<div class="rail"><i></i><div class="dots">'+marks+'</div><input type="range" min="0" max="'+d.duration+'" step="0.001" value="0" aria-label="Replay time"></div>'+
  '<button class="rate" title="Change playback speed" aria-label="Change playback speed">'+this.speed+'×</button>'+
  '<button class="mode"></button>'+button('full','Full screen','expand')+'</div>'+
  (mini?shotControls(d):'')+
  '<div class="error" hidden role="alert"></div>';
  const q=s=>el.querySelector(s);
  this.movies=Array.from(el.querySelectorAll('video'));
  this.master=this.movies.at(-1);
  this.guide=this.movies.at(-2);
  this.source=hasReference?this.movies[0]:null;
  this.slider=q('.rail input');this.fill=q('.rail i');this.time=q('.time b');this.control=q('.play');this.mode=q('.mode');
  this.stages=Array.from(el.querySelectorAll('.stageText'));this.keys=Array.from(el.querySelectorAll('.key'));this.meters=Array.from(el.querySelectorAll('.meter'));
  this.error=q('.error');this.prev=-1;
  for(const v of this.movies){
   v.muted=true;v.playbackRate=this.speed;
   v.onerror=()=>{if(!v.isConnected)return;this.error.textContent='Unable to open '+v.getAttribute('src')+'. Keep the media folder next to this page.';this.error.hidden=false;this.pause();};
   v.onloadedmetadata=()=>{if(v.isConnected&&at>0&&this.master.currentTime<.01)this.seek(at)};
  }
  this.master.onended=()=>{
   if(!this.master.isConnected||!this.playing)return;
   if(mini){this.pause();return}
   this.sourceOffset=this.source?.currentTime||0;this.seek(0);this.start(false);
  };
  this.master.ontimeupdate=()=>{if(!this.playing&&this.master.isConnected)this.draw(this.master.currentTime)};
  this.keys.forEach(b=>b.onclick=()=>this.nextKey(b.dataset.key));
  this.control.onclick=()=>this.toggle();
  q('.rate').onclick=()=>{
   this.speed=({1:.5,.5:.25,.25:1.5,1.5:1})[this.speed];
   for(const v of this.movies)v.playbackRate=this.speed;
   q('.rate').textContent=this.speed+'×';
  };
  q('.full').onclick=()=>this.full();
  this.fullIcon();
  this.mode.onclick=()=>{
   if(this.focus){this.enlarge(this.focus);return}
   if(p){this.load(id,variant==='render'?'proxy':'render',this.master.currentTime);return}
   this.wipe(!this.wiping);
  };
  el.querySelectorAll('.pane').forEach(node=>{
   node.querySelector('.zoom').onclick=()=>this.enlarge(node);
   const movie=node.querySelector('video'),link=document.createElement('a');
   link.href=movie.getAttribute('src');link.target='_blank';link.rel='noopener';
   link.title='Open complete clip';link.setAttribute('aria-label','Open complete '+node.dataset.name+' clip');link.innerHTML='↗';
   node.querySelector('.paneHead').insertBefore(link,node.querySelector('.zoom'));
   node.querySelector('.screen').onclick=e=>{if(!e.target.closest('.wipe'))this.toggle()};
  });
  this.slider.onpointerdown=()=>{this.dragging=true;this.pause(false)};
  this.slider.oninput=()=>this.seek(+this.slider.value);
  this.slider.onpointerup=this.slider.onpointercancel=()=>{this.dragging=false;if(this.wanted)this.start(false)};
  this.slider.onchange=()=>{if(this.dragging){this.dragging=false;if(this.wanted)this.start(false)}};
  if(mini)bindShots(this);
  this.updateMode();this.seek(at);this.draw(at);this.playIcon();
  if(this.visible&&this.wanted)this.start(false);
 }
 updateMode(){
  const [symbol,label]=this.focus?['film','All views']:this.paired?['split',this.variant==='render'?'Proxies':'Renders']:this.wiping?['film','All views']:['split','Wipe'];
  this.mode.innerHTML=icon(symbol)+label;this.mode.title='Show '+label.toLowerCase();
 }
 enlarge(node){
  if(this.wiping)this.wipe(false);
  const old=this.focus;this.focus=old===node?null:node;
  this.root.toggleAttribute('data-focus',!!this.focus);
  this.root.querySelectorAll('.pane').forEach(n=>{
   n.classList.toggle('large',n===this.focus);
   const b=n.querySelector('.zoom');b.innerHTML=icon(n===this.focus?'exit':'zoom');
   b.title=n===this.focus?'All views':'Enlarge '+n.dataset.name;
   b.setAttribute('aria-label',b.title);
  });
  this.updateMode();
 }
 wipe(enabled){
  this.wiping=enabled;
  const area=this.root.querySelector('.render .screen'),title=this.root.querySelector('.render strong');
  if(enabled){
   this.guide.classList.add('wipeVid');area.append(this.guide);
   const resize=()=>{
    const scale=Math.min(area.clientWidth/(this.master.videoWidth||1344),area.clientHeight/(this.master.videoHeight||768));
    const w=(this.master.videoWidth||1344)*scale,h=(this.master.videoHeight||768)*scale;
    Object.assign(this.guide.style,{left:(area.clientWidth-w)/2+'px',top:(area.clientHeight-h)/2+'px',width:w+'px',height:h+'px',objectFit:'fill'});
    const edge=area.querySelector('.wipe');
    if(edge)Object.assign(edge.style,{left:(area.clientWidth-w)/2+'px',right:(area.clientWidth-w)/2+'px'});
   };
   this.observer=new ResizeObserver(resize);
   this.observer.observe(area);
   area.insertAdjacentHTML('beforeend','<div class="wipe"><i class="divider"></i><input aria-label="Proxy to render boundary" type="range" min="0" max="100" step="0.1" value="50"></div>');
   const input=area.querySelector('input');
   input.oninput=()=>{area.querySelector('.divider').style.left=input.value+'%';this.guide.style.clipPath='inset(0 '+(100-input.value)+'% 0 0)'};
   title.textContent='Proxy';
   title.insertAdjacentHTML('afterend','<span class="renderLabel">Render</span>');
  }else{
   this.root.querySelector('.proxy .screen').append(this.guide);
   this.observer?.disconnect();this.guide.removeAttribute('style');this.guide.classList.remove('wipeVid');area.querySelector('.wipe')?.remove();
   title.nextElementSibling?.closest('.renderLabel')?.remove();title.textContent='Render';
  }
  this.root.toggleAttribute('data-wipe',enabled);this.updateMode();
  if(this.playing)this.start(false);
 }
 fullIcon(){
  const b=this.root.querySelector('.full');if(!b)return;
  const large=!!document.fullscreenElement||this.root.classList.contains('pop');
  b.title=large?'Exit full screen':'Full screen';b.setAttribute('aria-label',b.title);b.innerHTML=icon(large?'restore':'expand');
 }
 async full(){
  if(this.root.classList.contains('pop')){this.root.classList.remove('pop');this.fullIcon();return}
  if(document.fullscreenElement){await document.exitFullscreen();return}
  try{await this.root.requestFullscreen()}catch{this.root.classList.add('pop');this.fullIcon()}
 }
 playIcon(){
  if(!this.control)return;
  this.control.title=this.playing?'Pause':'Play';
  this.control.setAttribute('aria-label',this.control.title);this.control.innerHTML=icon(this.playing?'pause':'play');
 }
 start(explicit=true){
  if(!this.d)return;
  if(explicit)this.wanted=true;
  if(this.master.ended||(this.variant==='miniature'&&this.master.currentTime>=this.end-.002))this.seek(0);
  const token=this.token=Symbol();
  this.playing=true;this.playIcon();
  Promise.all(this.movies.map(v=>v.play())).catch(e=>{
   if(this.token===token&&e.name!=='AbortError')this.pause(false);
  });
  cancelAnimationFrame(this.raf);this.frame();
 }
 pause(explicit=true){
  if(explicit)this.wanted=false;
  this.token=null;this.playing=false;this.playIcon();
  cancelAnimationFrame(this.raf);this.movies?.forEach(v=>v.pause());
  if(this.master&&this.master.readyState>0&&!this.dragging)this.seek(this.master.currentTime);
 }
 toggle(){if(this.playing)this.pause();else this.start()}
 seek(t){
  t=Math.max(0,Math.min(this.end-.001,t));
  for(const v of this.movies){
   const time=v===this.source&&v.duration?(t+this.sourceOffset)%v.duration:t;
   if(Math.abs(v.currentTime-time)>.002||!v.readyState)v.currentTime=time;
  }
  this.draw(t);
 }
 nextKey(key){
  const entries=this.shownSpans.filter(x=>x[2]===key);
  if(!entries.length)return;
  const t=this.master.currentTime;
  const next=entries.find(x=>x[0]/this.d.hz>t+.075)||entries[0];
  this.seek(next[0]/this.d.hz+.002);
 }
 frame(){
  if(!this.playing)return;
  const t=this.master.currentTime;
  for(const v of this.movies){
   if(v===this.master||!v.duration||v.seeking)continue;
   const target=v===this.source?(t+this.sourceOffset)%v.duration:t;
   const delta=target-v.currentTime;
   if(Math.abs(delta)>.095)v.currentTime=target;
   if(v.paused&&!v.ended&&this.master.readyState>=2)v.play().catch(()=>{});
  }
  this.draw(t);
  this.raf=requestAnimationFrame(()=>this.frame());
 }
 draw(t){
  const d=this.d;
  if(!this.dragging)this.slider.value=t;
  this.fill.style.width=(t/d.duration*100)+'%';this.time.textContent=fmt(t);
  if(d.cues){this.drawShot(t);return}
  const k=Math.floor(t*d.hz);
  if(k===this.prev)return;
  this.prev=k;
  for(const b of this.keys){
   // A short tap stays visible. Extending a direction could show two
   // opposite keys at the same time during a turn.
   const lit=this.shownSpans.some(([a,z,s])=>s===b.dataset.key&&k>=a&&k<(dpad.includes(s)?z:Math.max(z,a+20)));
   b.classList.toggle('lit',lit);
  }
  const row=d.rows[Math.min(d.rows.length-1,Math.floor(t*d.rate))];
  for(const stage of this.stages)stage.textContent=Array.isArray(row[0])?row[0][stage.dataset.pane]:row[0];
  for(const el of this.meters){
   const i=Number(el.dataset.index),m=d.metrics[i],v=row[i+1];
   el.querySelector('b').textContent=(typeof v==='number'?v.toFixed(m.d):v)+(m.unit?' '+m.unit:'');
  }
 }
}
function shotControls(d){
 const jumps=d.cues.map((c,i)=>'<button type="button" title="Jump to '+c.phase+' at '+c.at+'s"><small aria-hidden="true">'+ordinal(i)+'</small>'+c.phase+'</button>').join('');
 return '<div class="scriptDeck"><div class="jumpList" role="group" aria-label="Jump to shot">'+jumps+'</div>'+
  '<div class="cueLine"><span></span><p></p></div></div>';
}
function bindShots(player){
 const root=player.root,cues=player.d.cues;
 const steps=Array.from(root.querySelectorAll('.jumpList button'));
 const line=root.querySelector('.cueLine');
 const go=i=>player.seek(cues[i].at+.002);
 steps.forEach((b,i)=>b.onclick=()=>go(i));
 player.drawShot=t=>{
  let i=cues.length-1;
  while(i>0&&t<cues[i].at)i--;
  if(player.prev===i)return;
  player.prev=i;
  const c=cues[i];
  steps.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  line.querySelector('span').textContent=!c.prompt?'Edit':'Prompt summary';
  line.querySelector('p').textContent=c.summary;
 };
}
// The triptych and the evolution replay each use one media clock.
class PackedReplay extends Player{
 controls(marks,extra=''){
  return '<div class="bar">'+button('play','Play','play')+
   '<div class="time"><b>0:00</b><span class="duration"> / '+fmt(this.end)+'</span></div>'+
   '<div class="rail"><i></i><div class="dots">'+marks+'</div><input type="range" min="0" max="'+this.end+'" step="0.001" value="0" aria-label="Replay time"></div>'+
   '<button class="rate" title="Change playback speed" aria-label="Change playback speed">'+this.speed+'×</button>'+
   extra+
   button('full','Full screen','expand')+'</div><div class="error" hidden role="alert"></div>';
 }
 bindMovie(){
  const el=this.root;
  const q=s=>el.querySelector(s),v=this.master=q('video');
  this.movies=[v];this.slider=q('.rail input');this.fill=q('.rail i');this.time=q('.time b');this.control=q('.play');
  v.muted=true;v.playbackRate=this.speed;
  v.onclick=this.control.onclick=()=>this.toggle();
  v.oncanplay=()=>{if(this.master===v&&this.visible&&this.wanted&&!document.hidden&&v.paused)this.start(false)};
  v.ontimeupdate=()=>{if(this.master===v)this.draw(v.currentTime)};
  v.onerror=()=>{if(this.master!==v)return;this.pause();q('.error').textContent='This replay could not be loaded.';q('.error').hidden=false};
  q('.rate').onclick=()=>{this.speed=({1:.5,.5:.25,.25:1.5,1.5:1})[this.speed];v.playbackRate=this.speed;q('.rate').textContent=this.speed+'×'};
  q('.full').onclick=()=>this.full();
  this.slider.oninput=()=>this.seek(+this.slider.value);
  this.slider.onpointerdown=()=>{this.dragging=true;this.pause(false)};
  this.slider.onchange=this.slider.onpointerup=this.slider.onpointercancel=()=>{
   if(!this.dragging)return;
   this.dragging=false;
   if(this.visible&&this.wanted&&!document.hidden)this.start(false);
  };
  this.playIcon();this.fullIcon();this.draw(0);
  if(this.visible&&this.wanted&&!document.hidden)this.start(false);
 }
}
// A single movie keeps input, proxy and render on the same frame.
class Recording extends PackedReplay{
 load(id,d=library[id]){
  this.pause(false);
  this.d=d;
  const el=this.root;
  this.end=d.duration;
  this.dragging=false;
  this.stopPainter();
  if(this.master){
   this.master.onerror=null;
   this.master.removeAttribute('src');
   this.master.load();
  }
  const version=d.mediaVersion||5;
  const marks=[...new Set((d.spans||[]).filter(([,,k])=>!dpad.includes(k)).map(([a])=>a))]
   .map(a=>'<b style="left:'+100*a/d.hz/d.duration+'%"></b>').join('');
  el.innerHTML='<div class="reel">'+
   '<div class="reference"><video class="recording" muted playsinline loop preload="metadata" poster="media/'+id+'-triptych.jpg?v='+version+'" src="media/'+id+'-triptych.mp4?v='+version+'"></video><span class="sideTag">Input Video</span><span class="sideTag middle">Proxy</span><span class="sideTag last">Render</span></div>'+
   '<div class="reveal"><canvas width="640" height="360" aria-label="Render on the left, Proxy on the right"></canvas>'+
   '<span class="sideTag">Render</span><span class="sideTag right">Proxy</span>'+
   '<div class="wipe"><i class="divider"></i><input type="range" aria-label="Render to proxy boundary" min="0" max="100" step="1" value="65"></div></div></div>'+
   this.controls(marks,'<button type="button" class="mode" aria-pressed="false"></button>');
  const q=s=>el.querySelector(s),v=this.master=q('video');
  this.mode=q('.mode');
  this.mode.onclick=()=>this.wipe(!this.wiping);
  this.boundary=q('.wipe input');
  this.boundary.value=this.cut??65;
  this.boundary.oninput=()=>this.adjustCut();
  this.ctx=q('canvas').getContext('2d',{alpha:false});
  v.onseeked=v.onloadeddata=v.onpause=()=>{if(v===this.master)this.paint()};
  this.wipe(!!this.wiping);
  v.setAttribute('aria-label',d.title+' — Input video, proxy and render'+(d.spans?' with subject-relative directions and recorded actions':' (AI-generated alternative outcome)'));
  this.bindMovie();
 }
 // In normal playback the browser presents the packed movie directly.
 // Only Wipe needs a canvas, sourced from the same decoded frame on each side.
 wipe(enabled){
  this.wiping=enabled;
  this.root.toggleAttribute('data-wipe',enabled);
  this.mode.setAttribute('aria-pressed',String(enabled));
  this.updateMode();
  if(enabled){this.adjustCut();this.frame()}
  else this.stopPainter();
 }
 adjustCut(){
  this.cut=Number(this.boundary.value);
  this.boundary.previousElementSibling.style.left=this.cut+'%';
  this.boundary.setAttribute('aria-valuetext',this.cut+'% render, '+(100-this.cut)+'% proxy');
  this.paint();
 }
 paint(){
  const v=this.master;
  if(!this.wiping||v.readyState<2||!v.videoWidth)return;
  const ctx=this.ctx,{width:w,height:h}=ctx.canvas;
  const x=Math.round(w*this.cut/100);
  const panel=v.videoWidth/3;
  const cut=panel*x/w;
  if(x)ctx.drawImage(v,2*panel,0,cut,v.videoHeight,0,0,x,h);
  if(x<w)ctx.drawImage(v,panel+cut,0,panel-cut,v.videoHeight,x,0,w-x,h);
 }
 stopPainter(){
  if(this.paintToken!=null){
   if(this.master.cancelVideoFrameCallback)this.master.cancelVideoFrameCallback(this.paintToken);
   else cancelAnimationFrame(this.paintToken);
   this.paintToken=null;
  }
 }
 pause(explicit=true){
  super.pause(explicit);
  this.stopPainter();
  this.paint();
 }
 frame(){
  if(!this.wiping||!this.playing||this.paintToken!=null)return;
  const v=this.master;
  const refresh=()=>{
   if(v!==this.master)return;
   this.paintToken=null;
   this.paint();
   this.frame();
  };
  this.paintToken=v.requestVideoFrameCallback?v.requestVideoFrameCallback(refresh):requestAnimationFrame(refresh);
 }

 draw(t){
  if(!this.dragging)this.slider.value=t;
  this.fill.style.width=100*t/this.end+'%';
  this.time.textContent=fmt(t);
 }
}
const stories={
 cafe:{
  tab:'Garden café',title:'From a box to a latte.',movie:'garden-cafe',strip:'garden-stages',cover:75,frames:1022,
  caption:'The proxy reveals the furniture in stages and highlights the active chair and cup in orange.',
  cues:[
   [0,'Box','Generate','A box sets the limits of a city on the garden table. The video model fills it with streets and buildings.'],
   [174,'City','Reconstruct','The generated city becomes a 3D street. Follow the visitor in yellow across the road to a storefront.'],
   [531,'Café','Generate','The proxy marks the counter and aisle. The video model fills the room with tables, chairs and shelves.'],
   [628,'Chair','Reconstruct','The furniture enters the proxy. The visitor pulls out the highlighted chair, steps around it and sits down.'],
   [804,'Order','Interact','A coffee order gives the barista a task. The proxy tracks the cup from the counter to the visitor’s table.']
  ]
 },
 rabbit:{
  tab:'Rabbit hole',title:'Down the rabbit hole.',movie:'rabbit-hole',strip:'rabbit-stages',cover:0,frames:484,
  caption:'The forest supplies the only reference image.',
  cues:[
   [0,'Forest','Follow','A white rabbit disappears under a tree. The explorer shrinks to follow it into the tunnel.'],
   [161,'Burrow','Generate','Two blocks suggest a table and a fridge. The video model fills in a warm kitchen around them.'],
   [214,'Fridge','Reconstruct','We rebuild the kitchen and give the fridge a hinged door. As it opens, the video model stocks the empty interior from a text prompt.'],
   [304,'Shelves','Reconstruct','We add shelves and groceries where they appeared. The explorer shrinks again and jumps to the mango half above the drawer.'],
   [394,'Mango','Interact','Between the tomatoes and eggs, the explorer takes two bites. Each contact leaves a dent in the 3D fruit.']
  ]
 },
 bot:{
  tab:'Tabletop bot',title:'Open the crate, wake the bot.',movie:'tabletop-bot',strip:'bot-stages',cover:75,frames:664,
  caption:'The keys replay the rover’s driving inputs. A rigid-body simulation determines how the mug tips and rolls.',
  cues:[
   [0,'Crate','Generate','The wooden box starts empty in the proxy. As the lid opens, the video model reveals a tracked base and a head with two glass eyes.'],
   [124,'Parts','Reconstruct','The two parts become separate objects in the proxy. The hand lifts out the base while the head stays in the box.'],
   [214,'Assemble','Interact','The hand sets the head on the mounting plate. The two parts now travel together, with a joint that lets the head turn.'],
   [304,'Wake','Generate','The proxy guides the head as it looks from side to side. The video model lights up the two lenses.'],
   [394,'Drive','Takeover','The rover tips the mug. Coffee spills across the wood and pools beside the cup as the rover backs away.']
  ]
 },
 hangar:{
  tab:'Mech hangar',title:'From the hangar to orbit.',movie:'mech-hangar',strip:'hangar-stages',cover:25,frames:844,
  caption:'The proxy replay reveals each part in stages. The pilot uses one rigid skeleton throughout. The video model adds the pilot’s stride and hand movements.',
  cues:[
   [0,'Entry','Reconstruct','The proxy starts empty. The stairs, pilot and steel doors take shape as the pilot climbs to the landing.'],
   [84,'Hangar','Discover','The doors open onto a blank space in the proxy. The hangar, boarding stairs and mech appear around the pilot.'],
   [321,'Cockpit','Reconstruct','The cabin fills in around the pilot. A seat, wheel and red button appear. The pilot walks around the seat and settles in.'],
   [532,'Launch','Extend','The gates open. The launch tunnel and a distant asteroid join the proxy as the mech accelerates into space.'],
   [669,'Fire','Interact','The pilot presses the red button. The proxy tracks the shot and breaks the asteroid into fragments on impact.']
  ]
 },
 dragon:{
  tab:'Storybook dragon',title:'Two knights, one dragon.',movie:'storybook-dragon',strip:'dragon-stages',cover:100,frames:574,
  caption:'The dragon has a single rigid skeleton in the proxy. The video model animates the wings and jaws. The arrows show movement from the red knight’s point of view.',
  cues:[
   [0,'Book','Approach','Follow the camera across the study to an open book. The castle and two knights start as illustrations on the page.'],
   [124,'Castle','Generate','A box above the pages marks the space where the video model unfolds a castle, a bridge and two knights.'],
   [214,'Bridge','Reconstruct','We rebuild the castle with an open passage through the gate. The knights cross the bridge together.'],
   [288,'Gate','Generate','Look through the arch. A dragon guards the courtyard in the video while the same space in the proxy is still empty.'],
   [394,'Battle','Takeover','The dragon now has a skeleton in the proxy. The silver knight strikes first, then the red knight leaps into the fight.']
  ]
 }
};
const evolutionMedia=file=>'media/'+file+'?v='+(file.startsWith('storybook-dragon.')?'f1a57fa1600b':/^(tabletop-bot|bot-stages)\./.test(file)?4:3);
class Evolution extends PackedReplay{
 seek(t){
  // A visitor with autoplay disabled can pick a stage before the first play.
  if(!this.master.readyState)this.master.preload='auto';
  super.seek(t);
 }
 load(id){
  this.pause(false);
  this.dragging=false;
  if(this.master){
   this.stacked.removeEventListener('change',this.paintStack);
   this.master.onerror=this.master.onloadeddata=this.master.onseeked=null;
   this.master.removeAttribute('src');
   this.master.load();
  }
  this.lastPaint=this.prev=null;
  const {title,tab,movie,strip,frames,cues,caption}=stories[id], fps=24;
  activate('evolutionTabs',id);
  $('evolutionTitle').textContent=title;
  $('evolutionCaption').textContent=caption;
  this.root.setAttribute('aria-label',tab+', synchronized proxy and render');
  this.root.style.setProperty('--poster','url('+evolutionMedia(movie+'.jpg')+')');
  this.end=frames/fps;
  this.d={id,duration:this.end,cues};
  const marks=cues.slice(1).map(([at])=>'<b style="left:'+100*at/frames+'%"></b>').join('');
  const stages=$('evolutionStages');
  stages.style.setProperty('--stages','url('+evolutionMedia(strip+'.jpg')+')');
  stages.innerHTML=cues.map(([at,name],i)=>
   '<button type="button" aria-controls="evolutionPlayer" style="--shot:'+100*i/(cues.length-1)+'%">'+
   '<span aria-hidden="true"></span><strong>'+name+'</strong><small><i aria-hidden="true">'+ordinal(i)+' · </i>'+fmt(at/fps)+'</small></button>').join('');
  const steps=Array.from(stages.children);
  steps.forEach((b,i)=>b.onclick=()=>{
   this.seek(cues[i][0]/fps+.002);
   if(this.wanted&&this.visible&&!this.playing)this.start(false);
  });
  this.root.innerHTML='<div class="evoFilm"><div class="evoFrame">'+
   '<video muted playsinline loop preload="none" disablepictureinpicture poster="'+evolutionMedia(movie+'.jpg')+'" src="'+evolutionMedia(movie+'.mp4')+'" aria-label="'+tab+' proxy and render"></video>'+
   '<span class="sideTag">Proxy</span></div><canvas width="960" height="540" aria-hidden="true"></canvas>'+
   '<span class="sideTag">Render</span></div>'+this.controls(marks)+
   '<div class="evoNote"><strong></strong><p></p></div>';
  const note=this.root.querySelector('.evoNote');
  const canvas=this.root.querySelector('canvas');
  const stacked=this.stacked=matchMedia('(max-width:640px) and (orientation:portrait)');
  // On narrow screens show the right half underneath the left, from the same frame.
  const paint=this.paintStack=()=>{
   const v=this.master;
   if(!stacked.matches||v.readyState<2||this.lastPaint===v.currentTime)return;
   this.lastPaint=v.currentTime;
   canvas.getContext('2d').drawImage(v,v.videoWidth/2,0,v.videoWidth/2,v.videoHeight,0,0,canvas.width,canvas.height);
  };
  this.drawShot=t=>{
   paint();
   let i=cues.length-1;
   while(i>0&&t*fps<cues[i][0])i--;
   if(i===this.prev)return;
   this.prev=i;
   steps.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
   note.firstChild.textContent=cues[i][2];
   note.lastChild.textContent=cues[i][3];
  };
  this.bindMovie();
  this.master.onloadeddata=this.master.onseeked=()=>{this.lastPaint=null;paint()};
  stacked.addEventListener('change',paint);
  canvas.onclick=()=>this.toggle();
 }
}
function ordinal(index){return String(index+1).padStart(2,'0')}
function showCount(button,count,unit){
 const badge=document.createElement('span');
 badge.className='choiceCount';
 badge.setAttribute('aria-hidden','true');
 badge.textContent=String(count);
 button.setAttribute('aria-label',button.textContent+', '+count+' '+unit);
 button.append(badge);
}
// Individual clips use stills from their own render. Only the selected video loads.
function clipChoices(bar,entries,kind,playerId,select){
 bar.replaceChildren();
 entries.forEach((entry,i)=>{
  const {id,label}=entry;
  const b=document.createElement('button');
  b.type='button';b.dataset.id=id;
  b.setAttribute('aria-controls',playerId);
  const preview=document.createElement('img');
  preview.src='media/choices/'+id+'.jpg';preview.alt='';preview.loading='lazy';
  const caption=document.createElement('span'),index=document.createElement('small');
  index.textContent=kind+' '+ordinal(i);
  caption.append(index,label);
  b.append(preview,caption);
  b.onclick=()=>select(entry);
  bar.append(b);
 });
}
const editCollections=[
 {label:'La La Land', choices:[
  {id:'kiss',label:'Kiss',title:'A kiss at dusk',description:'The dancers take each other’s hands, step closer and kiss as the city lights come on.'},
  {id:'spar',label:'Fight',title:'A change of footwork',description:'The same turn leads into a boxing stance. The dancers trade punches, block and step back.'}
 ]},
 {label:'World Cup', choices:[
  {id:'mbappe',label:'Mbappé',title:'A save to the left',description:'Martínez dives left to stop Mbappé’s penalty. He raises a fist as Mbappé puts his hands on his head.'},
  {id:'muani',label:'Kolo Muani',title:'A save to the right',description:'Martínez gets a glove to Kolo Muani’s shot and sends the ball wide of the right post.'}
 ]},
 {label:'The Avengers', choices:[
  {id:'loki',label:'Loki',title:'The decoy',description:'The figure Hulk slams into the floor dissolves into green sparks. Loki reappears behind him and sends him flying.'},
  {id:'thor',label:'Thor',title:'The counterstrike',description:'Thor stops Hulk’s punch with one hand, then swings his hammer and knocks Hulk out of frame.'}
 ]},
 {label:'Bowling', choices:[
  {id:'split',label:'Through the gap',frames:98,title:'A clean miss',description:'The ball passes through the gap between the standing pins without touching either side.'},
  {id:'rack',label:'Into the gutter',frames:107,title:'Left of the pins',description:'The ball veers into the left gutter and rolls past the full rack. Every pin stays upright.'}
 ]}
];
function setupEditing(){
 const player=new Recording($('editPlayer'),false);
 const groups=$('editGroups'),choices=$('editChoices');
 function choose(group,edit,user=true){
  const first=group.choices[0].id;
  if(choices.dataset.collection!==first){
   activate('editGroups',first);
   choices.dataset.collection=first;
   choices.setAttribute('aria-label',group.label+' edits');
   clipChoices(choices,group.choices,'Edit','editPlayer',entry=>choose(group,entry));
  }
  activate('editChoices',edit.id);
  $('editTitle').textContent=edit.title;
  $('editDesc').textContent=edit.description;
  if(user)player.wanted=!prefersStill;
  player.load('edits/'+edit.id,{...edit,duration:(edit.frames||124)/24,mediaVersion:1});
  if(user){
   const url=new URL(location.href);
   url.searchParams.set('edit',edit.id);
   url.hash='editing';
   try{history.replaceState(null,'',url)}catch{}
  }
 }
 for(const group of editCollections){
  const first=group.choices[0];
  const b=document.createElement('button');
  b.type='button';b.className='tab';b.dataset.id=first.id;
  b.setAttribute('aria-controls','editChoices editPlayer');
  b.onclick=()=>choose(group,first);
  const img=document.createElement('img');
  img.alt='';img.loading='lazy';img.src='media/edits/'+first.id+'-thumb.jpg';
  b.append(img,group.label);
  showCount(b,group.choices.length,'edits');
  groups.append(b);
 }
 const id=params.get('edit');
 const initial=editCollections.find(g=>g.choices.some(e=>e.id===id))||editCollections[0];
 choose(initial,initial.choices.find(e=>e.id===id)||initial.choices[0],false);
}
// Cut times use the original frame indices, including repeat visits to a camera.
const cameraReplays=[
 {id:'avengers',title:'The Avengers',fps:30,frames:332,cuts:[[0,'A'],[77,'B'],[244,'C'],[313,'D']]},
 {id:'world-cup',title:'World Cup',fps:30,frames:698,cuts:[[0,'A'],[122,'B'],[296,'C'],[376,'D'],[439,'C'],[512,'E']]},
 {id:'friends',title:'Friends',fps:25,frames:1604,cuts:[[0,'A'],[70,'B'],[305,'C'],[397,'D'],[423,'E'],[645,'F'],[681,'E'],[874,'C'],[907,'A'],[938,'C'],[987,'D'],[997,'C'],[1057,'A'],[1149,'D'],[1231,'C'],[1321,'B']]}
];
class CameraReplay extends PackedReplay{
 load(scene){
  this.pause(false);
  if(this.master){
   this.portrait.removeEventListener('change',this.repaint);
   this.master.onerror=this.master.oncanplay=this.master.onloadeddata=this.master.onseeked=this.master.ontimeupdate=null;
   this.master.removeAttribute('src');
   this.master.load();
  }
  const {id,title,fps,frames,cuts}=scene, asset='media/cameras/'+id;
  this.d=scene;
  this.dragging=false;
  this.end=frames/fps;
  activate('cameraTabs',id);
  const marks=cuts.slice(1).map(([at])=>'<b style="left:'+100*at/frames+'%"></b>').join('');
  this.root.innerHTML='<div class="cameraFilm">'+
   '<video playsinline muted loop preload="none" disablepictureinpicture poster="'+asset+'.jpg" src="'+asset+'.mp4" aria-label="'+title+' footage, proxy and camera layout"></video>'+
   '<canvas width="1076" height="1140" aria-hidden="true"></canvas></div>'+
   '<div class="cameraCuts" role="group" aria-label="Jump to a shot" style="--columns:'+Math.min(8,cuts.length)+'"></div>'+
   this.controls(marks);
  const row=this.root.querySelector('.cameraCuts');
  const buttons=cuts.map(([at,cam],i)=>{
   const b=document.createElement('button');
   b.type='button';
   b.textContent=cam;
   b.dataset.camera=cam;
   b.title='Shot '+(i+1)+' of '+cuts.length+', camera '+cam+' at '+fmt(at/fps);
   b.setAttribute('aria-label',b.title);
   b.style.flexGrow=(cuts[i+1]?.[0]??frames)-at;
   b.onclick=()=>{
    if(!this.master.readyState)this.master.preload='auto';
    this.seek((at+.1)/fps);
   };
   row.append(b);
   return b;
  });
  // On phones, place input and proxy side by side above the camera map.
  // The poster and the decoded frames use the same crop rectangles.
  const portrait=this.portrait=matchMedia('(max-width: 740px) and (orientation: portrait)');
  const canvas=this.root.querySelector('canvas'),v=this.root.querySelector('video');
  const poster=new Image();
  let painted=null,prev=-1;
  this.repaint=()=>{
   if(!portrait.matches||v!==this.master)return;
   const src=v.readyState>=2?v:poster;
   if(src===poster&&!poster.naturalWidth){
    if(!poster.src)poster.src=v.poster;
    return;
   }
   const key=src===poster?-1:v.currentTime;
   if(painted===key)return;
   painted=key;
   const ctx=canvas.getContext('2d');
   ctx.drawImage(src,0,0,832,422,0,0,534,271);
   ctx.drawImage(src,0,438,832,422,542,0,534,271);
   ctx.drawImage(src,844,0,1076,860,0,280,1076,860);
  };
  canvas.onclick=()=>this.toggle();
  poster.onload=v.onloadeddata=v.onseeked=this.repaint;
  portrait.addEventListener('change',this.repaint);
  this.draw=t=>{
   if(!this.dragging)this.slider.value=t;
   this.fill.style.width=100*t/this.end+'%';
   this.time.textContent=fmt(t);
   this.repaint();
   let i=cuts.length-1;
   while(i>0&&t*fps<cuts[i][0])i--;
   if(i===prev)return;
   if(prev>=0)buttons[prev].removeAttribute('aria-current');
   buttons[i].setAttribute('aria-current','step');
   prev=i;
  };
  this.bindMovie();
 }
}
function setupCameras(){
 const player=new CameraReplay($('cameraPlayer'),false);
 for(const scene of cameraReplays){
  const node=document.createElement('button');
  node.type='button';node.className='tab';node.dataset.id=scene.id;
  node.setAttribute('aria-controls','cameraPlayer');
  node.innerHTML='<img loading="lazy" alt="" src="media/cameras/'+scene.id+'-thumb.jpg">'+scene.title;
  node.onclick=()=>{
   if(player.d===scene)return;
   player.wanted=!prefersStill;
   player.load(scene);
   const url=new URL(location.href);
   url.searchParams.set('camera',scene.id);
   url.hash='cameras';
   try{history.replaceState(null,'',url)}catch{}
  };
  $('cameraTabs').append(node);
 }
 player.load(cameraReplays.find(scene=>scene.id===params.get('camera'))||cameraReplays[0]);
}
const main=new Recording($('mainPlayer'),false),pair=new Player($('pairPlayer'),true);
if(!embed){
 setupCameras();
 setupEditing();
 const overview=$('overviewVideo'),playOverview=$('overviewPlay');
 overview.controls=false;
 playOverview.hidden=false;
 playOverview.onclick=()=>{
  playOverview.hidden=true;
  overview.controls=true;
  overview.focus({preventScroll:true});
  overview.play().catch(()=>{ /* Native controls remain available for a retry. */ });
 };
 const evolution=new Evolution($('evolutionPlayer'),false);
 for(const [id,story] of Object.entries(stories)){
  const node=document.createElement('button');
  node.className='tab';node.type='button';node.dataset.id=id;
  node.setAttribute('aria-controls','evolutionPlayer');
  node.innerHTML='<span aria-hidden="true" style="background-image:url('+evolutionMedia(story.strip+'.jpg')+');--cover:'+story.cover+'%"></span>'+story.tab;
  node.onclick=()=>{
   if(evolution.d.id===id)return;
   evolution.wanted=!prefersStill;
   evolution.load(id);
   const url=new URL(location.href);
   url.searchParams.set('evolution',id);
   url.hash='evolution';
   try{history.replaceState(null,'',url)}catch{}
  };
  $('evolutionTabs').append(node);
 }
 const story=params.get('evolution');
 evolution.load(Object.hasOwn(stories,story)?story:'cafe');
}
const miniPlayer=embed?null:new Player($('miniPlayer'),false);
// Each room opens on its first recording. Every action also has a direct link.
const scenes=[
 ['park','Park'],['garden','Garden'],['hall','Museum'],
 ['fridge','Kitchen',[['fridge','Fridge door'],['freezer','Freezer drawer'],['chair','Dining chair']]],
 ['living','Living room',[['living','Coffee mug'],['living-cabinet','TV cabinet'],['living-table','Coffee table']]],
 ['study','Study',[['study','Desk drawer'],['study-chair','Armchair'],['study-bird','Bird figurine']]],
 ['duel','Staff duel'],['track','Raceway'],['drive','City drive']
];
function sceneFor(id){
 return scenes.find(([key,,actions])=>key===id||actions?.some(([action])=>action===id));
}
const pairs=[['weather','Changing weather'],['spill','Spilled water'],['floor','Chair on wood / ice'],['road','Car on asphalt / ice'],['material','Chair material']];
function tabs(container,data,fn){
 for(const [id,title,actions]of data){
  const node=document.createElement('button');
  node.type='button';node.className='tab';node.dataset.id=id;node.title=title;
  const d=library[id];const asset=d.pair?conditionAsset(d,d.pair.length-1)+'-anchor':id==='fridge'?'roomA-anchor':id+'-render';
  const version=d.mediaVersion?'?v='+d.mediaVersion:'';
  node.innerHTML='<img src="media/'+asset+'.jpg'+version+'" alt="">'+title;
  if(actions){
   showCount(node,actions.length,'actions');
   node.setAttribute('aria-controls','interactions mainPlayer');
  }
  node.onclick=()=>fn(id,true);$(container).append(node);
 }
}
function activate(container,id){
 for(const n of $(container).children){
  const selected=n.dataset.id===id;
  n.setAttribute('aria-pressed',selected);
  if(selected&&$(container).scrollWidth>$(container).offsetWidth)
   $(container).scrollLeft=n.offsetLeft-$(container).offsetLeft-12;
 }
}
function select(id,user=false){
 const [scene,title,actions]=sceneFor(id);
 activate('scenes',scene);
 const bar=$('interactions');
 if(bar.dataset.scene!==scene){
  bar.dataset.scene=scene;
  bar.hidden=!actions;
  if(actions){
   bar.setAttribute('aria-label',title+' interactions');
   clipChoices(bar,actions.map(([id,label])=>({id,label})),'Action','mainPlayer',entry=>select(entry.id,true));
  }else bar.replaceChildren();
 }
 if(actions)activate('interactions',id);
 if(user)main.wanted=true;
 main.load(id);
 $('sceneTitle').textContent=library[id].title;
 $('sceneDesc').textContent=library[id].description;
 if(user)link();
}
function compare(id,user=false){
 const d=library[id];activate('pairs',id);
 if(user)pair.wanted=true;
 pair.load(id);
 $('pairTitle').textContent=d.title;
 $('physicsNote').textContent=d.note||(id==='material'
  ?'The two chairs receive the same push but differ in mass and friction. The figures show peak horizontal displacement in the proxy.'
  :'The agent identifies changes in the opening frame and estimates physical properties. Both recordings share the same inputs and camera settings.');
 $('pairDesc').textContent=d.description;
 const finding=d.finding||(id==='floor'?'chair displacement':'braking path');
 const details=d.details||(id==='floor'?['Friction 0.50','Friction 0.06']:
   ['Friction 0.50 · Grip scale 1.00','Friction 0.06 · Grip scale 0.18']);
 $('results').innerHTML=d.pair.map((name,i)=>
   '<div class="finding"><img src="media/'+conditionAsset(d,i)+'-anchor.jpg" alt="'+name+(d.conditionsOnly?' result':' reference frame')+'">'+
   '<div><span>'+name+' · '+finding+'</span><strong>'+d.summary[i]+'</strong><span>'+details[i]+'</span></div></div>'
 ).join('');
 if(user)link();
}
function link(){
 const url=new URL(location.href);
 url.searchParams.set('scene',main.d.id);url.searchParams.set('compare',pair.d.id);
 if(miniPlayer?.d)url.searchParams.set('world',miniPlayer.d.id);
 try{history.replaceState(null,'',url)}catch{}
}
tabs('scenes',scenes,select);tabs('pairs',pairs,compare);
const requestedScene=params.get('scene');
if(!embed||!library[embed].pair)select(embed||(sceneFor(requestedScene)?requestedScene:'park'));
if(!embed||library[embed].pair)compare(embed||(pairs.find(([id])=>id===params.get('compare'))?.[0]||pairs[0][0]));
if(miniPlayer){
 const worlds=window.MINIATURES;
 function chooseWorld(id,user=false){
  const d=worlds[id];
  activate('worldTabs',id);
  $('worldTitle').textContent=d.title;
  $('cableNote').hidden=id!=='cable';
  $('worldDesc').textContent=d.description;
  $('explore').href='worlds/'+id+'.html?v=4';
  $('explore').setAttribute('aria-label','Explore '+d.title+' in 3D (opens in a new tab)');
  if(user)miniPlayer.wanted=true;
  miniPlayer.load(id,'miniature');
  if(user)link();
 }
 for(const {id,tab} of Object.values(worlds)){
  const node=document.createElement('button');
  node.className='tab';node.dataset.id=id;
  node.innerHTML='<img src="worlds/'+id+'-cover.jpg?v=4" alt="">'+tab;
  node.onclick=()=>chooseWorld(id,true);$('worldTabs').append(node);
 }
 chooseWorld(Object.hasOwn(worlds,params.get('world'))?params.get('world'):Object.keys(worlds)[0]);
}
if(embed){
 document.title=library[embed].title+' · World2Code';
 if(window.parent!==window) new ResizeObserver(()=>window.parent.postMessage({type:'inverseCWM:height',scene:embed,height:document.body.offsetHeight},'*')).observe(document.body);
}
document.addEventListener('keydown',e=>{
 if(e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,button,a,#overviewVideo'))return;
 const v=viewers.find(v=>v.root.matches(':hover,:fullscreen,.pop'))||viewers.find(v=>v.visible);
 if(!v)return;
 if(e.key==='Escape'&&v.root.classList.contains('pop'))v.full();
 if(e.code==='Space'){e.preventDefault();v.toggle()}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();v.seek(v.master.currentTime+(e.key==='ArrowRight'?1:-1)/(v.d?.fps||24))}
});
