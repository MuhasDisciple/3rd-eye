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
const night=document.querySelector('.night'),eye=document.querySelector('.eye'),last=document.querySelector('.last');
const motion=matchMedia('(prefers-reduced-motion:no-preference)').matches,later=ms=>new Promise(r=>setTimeout(r,ms));
let calm=!motion,moved=0;
const whenSeen=(el,run,threshold=.35)=>new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();run()}},{threshold}).observe(el);
// A blink is the lid closing for a moment. The lid is the shape the picture is cut to.
function blink(where,id,times=1){
  if(calm)return;
  where.querySelector('.'+id+'-open').animate([{transform:'scaleY(1)'},{transform:'scaleY(.03)',offset:.42},{transform:'scaleY(1)'}],{duration:250,iterations:times,easing:'ease-in-out'});
}
if(motion){
  // Loops rest while nobody can see them.
  for(const el of [night,last])new IntersectionObserver(e=>el.classList.toggle('away',!e.at(-1).isIntersecting)).observe(el);
  const glances=[[-88,-6],[95,16],[0,-8],[60,24],[-40,18]];let turn=0;
  setTimeout(async function live(){
    while(true){
      await later(2600+Math.random()*2600);
      if(calm||document.hidden||night.classList.contains('away'))continue;
      // Left alone, it looks around: at the message, at the invoice, at you.
      if(Date.now()-moved>3500){const small=innerWidth<1000?.45:1,[x,y]=glances[turn++%glances.length];eye.style.setProperty('--x',x*small+'px');eye.style.setProperty('--y',y+'px');eye.style.setProperty('--px',(-x/160).toFixed(2))}
      if(Math.random()<.9)blink(night,'e',Math.random()<.2?2:1);
    }
  },4600);
  eye.onclick=()=>blink(night,'e',2);
  whenSeen(last,()=>{last.classList.add('seen');setTimeout(()=>blink(last,'z',2),2600)},.4);
  last.previousElementSibling.addEventListener('pointerenter',()=>blink(last,'z'));
  last.onclick=()=>blink(last,'z');
  const still=document.querySelector('.still');still.hidden=false;
  still.onclick=()=>{calm=!calm;document.documentElement.classList.toggle('calm',calm);still.setAttribute('aria-pressed',calm);
    for(const n of ['--x','--y','--px','--wide'])eye.style.removeProperty(n)};
  const steps=document.querySelector('.steps');whenSeen(steps,()=>steps.classList.add('seen'));

  // A small eye reads the message, one promise at a time, and each answer lands under it.
  const part=document.getElementById('promise'),quote=part.querySelector('blockquote'),walker=part.querySelector('.walker'),phrases=[...quote.querySelectorAll('a')];
  const goTo=a=>{const q=quote.getBoundingClientRect(),r=a.getClientRects()[0];walker.style.setProperty('--wx',r.left-q.left+r.width/2-23+'px');walker.style.setProperty('--wy',r.top-q.top-26+'px')};
  const finish=()=>{for(const a of phrases){a.classList.add('read');document.getElementById(a.dataset.check).classList.add('done')}};
  part.classList.add('walk');
  whenSeen(quote,async()=>{
    for(const a of phrases){
      if(calm)break;
      goTo(a);walker.classList.add('on');await later(700);
      a.classList.add('read');await later(350);
      document.getElementById(a.dataset.check).classList.add('done');await later(650);
    }
    finish();await later(500);walker.classList.remove('on');
  },.6);
  for(const a of phrases)a.addEventListener('focus',finish)
  addEventListener('resize',()=>walker.classList.remove('on'));
}
if(matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches)setTimeout(()=>{
  night.onpointermove=e=>{
    if(calm)return;
    moved=Date.now();
    const r=eye.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height*.6,far=Math.hypot(x,y)||1,pull=Math.min(1,far/260);
    eye.style.setProperty('--x',x/far*pull*105+'px');eye.style.setProperty('--y',y/far*pull*34+'px');
    eye.style.setProperty('--px',Math.max(-1,Math.min(1,-x/700)).toFixed(3));
    eye.style.setProperty('--wide',(far<150?1.25:1));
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
let shown='',typing=false,wait;
function read(){
  const s=suggestTerms(mine.value,{sentAt:new Date().toISOString(),zone:Intl.DateTimeFormat().resolvedOptions().timeZone});
  const rows=[['visit','A visit','Google Calendar',s.visit.date?day(s.visit.date):'Date not clear'],
    ['fee','A waived charge','Stripe',s.fee.cents?'$'+(s.fee.cents/100).toFixed(2).replace(/\.00$/,''):'Amount not clear'],
    ['send','An invoice to send','Gmail',s.send.date?day(s.send.date)+(s.send.time?' by '+hour(s.send.time):''):'Date not clear']].filter(([k])=>s[k].on);
  const now=JSON.stringify([rows.map(([k,,,v])=>[k,v,s[k].sure]),typing||s.other,!mine.value.trim()]);
  if(now===shown)return;
  shown=now;const had=new Set([...found.querySelectorAll('.hit')].map(n=>n.dataset.is));
  found.replaceChildren();
  for(const [k,what,where,value] of rows){
    const card=add('div','',found,'hit '+(s[k].sure?'ok':'unsure'));
    card.dataset.is=k+value+s[k].sure;if(!had.has(card.dataset.is))card.classList.add('new');
    add('span',what,card,'what');add('strong',value,card);
    add('p',s[k].sure?'It would compare this with '+where+'.':'Please check. '+s[k].doubts.join(' '),card);
  }
  if(!rows.length)add('p',mine.value.trim()?'Nothing it can check in that. It looks for visit dates, waived charges and invoices you said you’d send.':'Type a message to see what it finds.',found,'none');
  if(!typing&&rows.length&&s.other.length)add('p','It won’t watch this part: '+s.other.map(o=>'“'+o.replace(/[.,!]$/,'')+'”').join(', '),found,'none');
}
mine.oninput=()=>{clearTimeout(wait);wait=setTimeout(read,250)};
for(const b of document.querySelectorAll('[data-say]'))b.onclick=()=>{stopTyping();mine.value=b.dataset.say;read()};
read();
// The first example types itself, so people see it read along. Touching the box hands it over at once.
const example=mine.value;
function stopTyping(){if(typing){typing=false;mine.value=example;read()}}
if(motion)whenSeen(mine,async()=>{
  if(calm||mine.value!==example||document.activeElement===mine)return;
  const area=mine.closest('.wrap');typing=true;found.setAttribute('aria-live','off');area.classList.add('reading');
  for(let i=1;i<=example.length&&typing&&!calm;i++){mine.value=example.slice(0,i);if(/[\s.,!]/.test(example[i-1])||i===example.length)read();await later(/[.!]/.test(example[i-1])?320:26)}
  stopTyping();area.classList.remove('reading');found.setAttribute('aria-live','polite');
},.7);
mine.addEventListener('pointerdown',stopTyping);mine.addEventListener('focus',stopTyping);
