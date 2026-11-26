// Keyboard chrome can shrink/pan the visual viewport independently of layout.
// CSS removes sticky overlays during entry; this only corrects clipped inputs.
export function installInputVisibility(win,doc){
 let queued=false;
 const schedule=()=>{
  if(queued)return;
  queued=true;
  win.requestAnimationFrame(()=>{
   queued=false;
   const input=doc.activeElement;
   if(win.innerWidth>600||!input?.matches('#product-form input'))return;
   const viewport=win.visualViewport;
   const top=(viewport?.offsetTop??0)+16;
   const bottom=(viewport?.offsetTop??0)+(viewport?.height??win.innerHeight)-16;
   const rect=input.getBoundingClientRect();
   if(bottom>top&&(rect.top<top||rect.bottom>bottom)){
    win.scrollBy({top:(rect.top+rect.bottom-top-bottom)/2,behavior:'instant'});
   }
  });
 };
 doc.addEventListener('focusin',schedule);
 win.addEventListener('resize',schedule);
 win.visualViewport?.addEventListener('resize',schedule);
}
if(typeof window!=='undefined')installInputVisibility(window,document);
