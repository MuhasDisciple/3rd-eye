// The whole brief shows without a scrollbar of its own.
const frame=document.querySelector('iframe');
function fit(){
  const page=frame.contentDocument?.documentElement;
  if(!page?.querySelector('main'))return;
  const size=()=>{frame.style.height=Math.ceil(page.getBoundingClientRect().height)+'px'};
  new ResizeObserver(size).observe(page);size();
}
frame.addEventListener('load',fit);fit();

for(const b of document.querySelectorAll('[data-check]')){
  const mark=on=>document.getElementById(b.dataset.check).classList.toggle('lit',on);
  b.onmouseenter=b.onfocus=()=>mark(true);b.onmouseleave=b.onblur=()=>mark(false);
}

// After it has caught the $150, the eye follows the pointer.
const night=document.querySelector('.night'),eye=document.querySelector('.eye');
if(matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches)setTimeout(()=>{
  night.onpointermove=e=>{
    const r=eye.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height*.6,far=Math.hypot(x,y)||1,pull=Math.min(1,far/260);
    eye.style.setProperty('--x',x/far*pull*105+'px');eye.style.setProperty('--y',y/far*pull*34+'px');
  };
  night.onpointerleave=()=>{eye.style.removeProperty('--x');eye.style.removeProperty('--y')};
},4600);
// On a small screen the catch waits until the invoice is in view.
const scene=document.querySelector('.scene');
new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){scene.classList.add('seen');o.disconnect()}},{threshold:.5}).observe(document.querySelector('.bill'));

const mine=document.getElementById('mine'),found=document.getElementById('found');
const day=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'});
const hour=t=>new Date('2000-01-01T'+t+'Z').toLocaleTimeString('en-US',{timeZone:'UTC',hour:'numeric',minute:'2-digit'}).replace(':00','').replace('12 PM','noon');
function add(tag,text,parent,name=''){const n=document.createElement(tag);n.textContent=text;n.className=name;parent.append(n);return n}
function read(){
  const s=suggestTerms(mine.value,{sentAt:new Date().toISOString(),zone:Intl.DateTimeFormat().resolvedOptions().timeZone});
  const rows=[['visit','A visit','Google Calendar',s.visit.date?day(s.visit.date):'Date not clear'],
    ['fee','A waived charge','Stripe',s.fee.cents?'$'+(s.fee.cents/100).toFixed(2).replace(/\.00$/,''):'Amount not clear'],
    ['send','An invoice to send','Gmail',s.send.date?day(s.send.date)+(s.send.time?' by '+hour(s.send.time):''):'Date not clear']].filter(([k])=>s[k].on);
  found.replaceChildren();
  for(const [k,what,where,value] of rows){
    const card=add('div','',found,'hit '+(s[k].sure?'ok':'unsure'));
    add('span',what,card,'what');add('strong',value,card);
    add('p',s[k].sure?'It would compare this with '+where+'.':'Please check. '+s[k].doubts.join(' '),card);
  }
  if(!rows.length)add('p',mine.value.trim()?'Nothing it can check in that. It looks for visit dates, waived charges and invoices you said you’d send.':'Type a message to see what it finds.',found,'none');
  if(rows.length&&s.other.length)add('p','It won’t watch this part: '+s.other.map(o=>'“'+o.replace(/[.,!]$/,'')+'”').join(', '),found,'none');
}
let wait;mine.oninput=()=>{clearTimeout(wait);wait=setTimeout(read,250)};
for(const b of document.querySelectorAll('[data-say]'))b.onclick=()=>{mine.value=b.dataset.say;read()};
read();
