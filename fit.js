// Keeps the bars, the assistant and the pop-ups inside the part of the page a person can really see.
// An app can hold this page in a frame taller than the screen, so "bottom" may be out of sight.
// Two invisible strips, one per edge, report how much of each edge is hidden. The keyboard is measured apart.
(()=>{
const R=document.documentElement,at={top:0,bottom:0},set=(n,v)=>R.style.setProperty(n,Math.round(v)+'px');
if(window.IntersectionObserver){
const steps=Array.from({length:201},(_,i)=>i/200),seen=new IntersectionObserver(es=>{for(const e of es){const k=e.target.dataset.edge,r=e.boundingClientRect,v=e.intersectionRect;
if(!r.height||!v.height)continue;
at[k]=k==='top'?Math.max(0,v.top-r.top):Math.max(0,r.bottom-v.bottom);set(k==='top'?'--hi':'--lo',at[k]<1?0:at[k]+1)}},{threshold:steps});
for(const k of['top','bottom']){const d=document.createElement('div');d.dataset.edge=k;d.setAttribute('aria-hidden','true');d.style.cssText=`position:fixed;left:0;width:1px;height:50%;${k}:0;visibility:hidden;pointer-events:none`;R.append(d);seen.observe(d)}}
const v=window.visualViewport;
if(v){const kb=()=>set('--kb',v.scale>1.02?0:Math.max(0,innerHeight-v.height-v.offsetTop));v.addEventListener('resize',kb);v.addEventListener('scroll',kb);kb()}
})();
