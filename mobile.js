const walletMotion = (() => {
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 let stopTransition = () => {};
 let appliedTheme;
 function clear(){stopTransition();stopTransition=()=>{}}
 function updateThemeColor(){
  const classes=document.documentElement.classList;
  document.querySelector('meta[name=theme-color]').content=
   classes.contains('wallet-opening')||classes.contains('face-pending')?'#94ed67':
   document.body.classList.contains('personal')?'#fcfcfc':'#f6f7ef';
 }
 function facePending(active){
  document.documentElement.classList.toggle('face-pending',active);
  updateThemeColor();
 }
 function assets(theme){
  if(theme===appliedTheme)return;
  appliedTheme=theme;
  const root=document.documentElement;
  if(theme?.film?.launchMark)root.style.setProperty('--wallet-mark','url("'+theme.film.launchMark+'")');
  else root.style.removeProperty('--wallet-mark');
 }
 // Measure the real card after layout. The same mark can land on different iPhone sizes.
 function fitLaunchToCard(cover){
  const strip=document.querySelector('.v-home .vstrip');
  if(!strip)return false;
  const viewport=cover.getBoundingClientRect();
  const card=strip.getBoundingClientRect();
  if(card.width<=0||card.left<viewport.left||card.right>viewport.right+1||
     card.top<viewport.top||card.bottom>viewport.bottom)return false;
  const destination=strip.querySelector('.vmark').getBoundingClientRect();
  const mark=cover.querySelector('.launch-mark').getBoundingClientRect();
  if(!mark.width||!destination.width)return false;
  const px=value=>value.toFixed(2)+'px';
  const inset=[card.top-viewport.top,viewport.right-card.right,viewport.bottom-card.bottom,card.left-viewport.left];
  cover.style.setProperty('--card-inset',inset.map(px).join(' '));
  const radius=getComputedStyle(strip);
  cover.style.setProperty('--card-radii',[radius.borderTopLeftRadius,radius.borderTopRightRadius,radius.borderBottomRightRadius,radius.borderBottomLeftRadius].join(' '));
  cover.style.setProperty('--flight-x',px(destination.x+destination.width/2-mark.x-mark.width/2));
  cover.style.setProperty('--flight-y',px(destination.y+destination.height/2-mark.y-mark.height/2));
  cover.style.setProperty('--mark-scale',Math.min(destination.width/mark.width,destination.height/mark.height));
  return true;
 }
 async function launch(activation,afterUnlock=false){
  const root=document.documentElement, cover=document.getElementById('launch-cover');
  if(!cover||!root.classList.contains('wallet-opening')){await activation;return}
  let ended=false, timer;
  function finish(){
   if(ended)return;
   ended=true;
   clearTimeout(timer);
   cover.onanimationend=null;
   root.classList.remove('wallet-opening','wallet-departing','wallet-landing');
   cover.style.removeProperty('--launch-time');
   updateThemeColor();
   document.getElementById('app').inert=false;
   window.removeEventListener('pagehide',finish);
   window.removeEventListener('resize',finish);
   document.removeEventListener('visibilitychange',onVisibility);
   reduced.removeEventListener('change',onMotion);
  }
  function onVisibility(){if(document.hidden)finish()}
  function onMotion(){if(reduced.matches)finish()}
  window.addEventListener('pagehide',finish,{once:true});
  reduced.addEventListener('change',onMotion);
  document.addEventListener('visibilitychange',onVisibility);
  document.getElementById('app').inert=true;
  document.querySelector('meta[name=theme-color]').content='#94ed67';
  timer=setTimeout(finish,6500);
  if(reduced.matches){await activation;finish();return}
  await Promise.all([activation,document.fonts.ready,new Promise(resolve=>setTimeout(resolve,afterUnlock?0:Math.max(0,200-performance.now())))]);
  // Give WebKit a painted starting frame, including after the native passkey sheet.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(ended)return;
  root.classList.toggle('wallet-landing',fitLaunchToCard(cover));
  cover.style.setProperty('--launch-time',afterUnlock?'540ms':'740ms');
  root.classList.add('wallet-departing');
  window.addEventListener('resize',finish,{once:true});
  cover.onanimationend=event=>{if(event.target===cover)finish()};
  clearTimeout(timer);timer=setTimeout(finish,1600);
 }
 function transition(from,to,style,outgoing,oldScroll){
  clear();
  if(!from||from===to||reduced.matches||document.hidden)return;
  const page=document.querySelector('.vscreen');
  if(!page)return;
  if(style==='forward'||style==='back'){
   const forward=style==='forward',timing={duration:300,easing:'cubic-bezier(.22,.7,.13,1)'};
   const animation=page.animate([{transform:'translateX('+(forward?'100%':'-24%')+')'},{transform:'translateX(0)'}],timing);
   let layer=null;
   if(outgoing){
    layer=document.createElement('div');layer.className='wallet-exit-layer '+(forward?'exit-behind':'exit-ahead');
    layer.inert=true;layer.setAttribute('aria-hidden','true');
    for(const element of outgoing.querySelectorAll('[id]'))element.removeAttribute('id');
    outgoing.style.marginTop=-oldScroll+'px';layer.append(outgoing);page.before(layer);
    layer.animate([{transform:'translateX(0)'},{transform:'translateX('+(forward?'-24%':'100%')+')'}],timing);
   }
   page.classList.add('pushed-page');
   const clean=()=>{layer?.remove();page.classList.remove('pushed-page')};
   animation.finished.then(clean,clean);
   stopTransition=()=>{animation.cancel();clean()};
   return;
  }
  const dock=document.querySelector('.vdock'),previous=dock?.querySelector('[data-v="'+from+'"]'),selected=dock?.querySelector('[aria-current]');
  if(previous&&selected){
   const marker=document.createElement('i');marker.className='vselection';marker.setAttribute('aria-hidden','true');
   marker.style.left=selected.offsetLeft+'px';marker.style.width=selected.offsetWidth+'px';
   dock.prepend(marker);dock.classList.add('dock-moving');
   const settle=()=>{marker.remove();dock.classList.remove('dock-moving')};
   marker.animate([{transform:'translateX('+(previous.offsetLeft-selected.offsetLeft)+'px)'},{transform:'translateX(0)'}],{duration:225,easing:'cubic-bezier(.22,.7,.13,1)'}).finished.then(settle,settle);
  }
  // Tab content is already local. Keep it interactive while the indicator settles.
  const track=document.createElement('div');
  track.className='wallet-load-track';
  track.setAttribute('aria-hidden','true');
  track.innerHTML='<i></i>';
  page.before(track);
  page.classList.add('page-appearing');
  const finish=()=>{track.remove();page.classList.remove('page-appearing')};
  const timeout=setTimeout(finish,400);
  track.onanimationend=event=>{if(event.target===track)finish()};
  stopTransition=()=>{clearTimeout(timeout);finish()};

 }
 reduced.addEventListener('change',()=>{if(reduced.matches)clear()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
 return {clear,transition,assets,launch,facePending,updateThemeColor};
})();

// Keep one-finger scrolling, carousels and form controls usable at the installed viewport size.
function preventZoom(event){if(event.cancelable)event.preventDefault()}
for(const name of ['gesturestart','gesturechange','gestureend']){
 document.addEventListener(name,preventZoom,{passive:false});
}
for(const name of ['touchstart','touchmove']){
 document.addEventListener(name,event=>{if(event.touches.length>1)preventZoom(event)},{passive:false});
}
document.addEventListener('dblclick',event=>{
 if(!event.target.closest('input,textarea,[contenteditable="true"]'))preventZoom(event);
},{passive:false});
let lastTap=null;
document.addEventListener('touchend',event=>{
 const point=event.changedTouches[0];
 if(!point||event.touches.length||event.target.closest('button,a,input,textarea,select,[contenteditable="true"]')){lastTap=null;return}
 if(lastTap&&lastTap.target===event.target&&event.timeStamp-lastTap.time<290&&Math.hypot(point.clientX-lastTap.x,point.clientY-lastTap.y)<22){
  preventZoom(event);lastTap=null;return;
 }
 lastTap={target:event.target,time:event.timeStamp,x:point.clientX,y:point.clientY};
},{passive:false});
document.addEventListener('touchcancel',()=>{lastTap=null},{passive:true});
document.addEventListener('wheel',event=>{if(event.ctrlKey)preventZoom(event)},{passive:false});


// The sheet handle owns the drag so scrolling a form never dismisses it.
let sheetDrag=null;
document.addEventListener('pointerdown',event=>{
 const handle=event.target.closest('dialog[open] .handle');
 if(!handle||!event.isPrimary||event.button!==0)return;
 const dialog=handle.closest('dialog');
 sheetDrag={dialog,id:event.pointerId,start:event.clientY};
 handle.setPointerCapture(event.pointerId);
 dialog.classList.add('sheet-dragging');
});
document.addEventListener('pointermove',event=>{
 if(!sheetDrag||sheetDrag.id!==event.pointerId)return;
 const distance=Math.max(0,event.clientY-sheetDrag.start);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)sheetDrag.dialog.style.transform='translateY('+distance+'px)';
});
function releaseSheet(event){
 if(!sheetDrag||sheetDrag.id!==event.pointerId)return;
 const {dialog,start}=sheetDrag;
 sheetDrag=null;
 const offset=dialog.style.transform;
 dialog.style.transform='';
 dialog.classList.remove('sheet-dragging');
 if(!dialog.open)return;
 if(event.type==='pointerup'&&event.clientY-start>=60&&!busy){dialog.close();return}
 if(offset&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  dialog.animate([{transform:offset},{transform:'none'}],{duration:140,easing:'ease-out'});
 }
}
document.addEventListener('pointerup',releaseSheet);
document.addEventListener('pointercancel',releaseSheet);
document.addEventListener('lostpointercapture',releaseSheet);
