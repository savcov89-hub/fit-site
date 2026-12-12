(() => {
'use strict';
const $ = (s,root=document)=>root.querySelector(s);
const all = (s,root=document)=>Array.from(root.querySelectorAll(s));
const listen=(el,evt,handler)=>el?.addEventListener(evt,handler);
const single=document.documentElement.classList.contains('solo');
const params=new URLSearchParams(location.search);
const source=(params.get('s')||params.get('utm_source')||'unknown').replace(/[^a-z0-9_-]/ig,'').slice(0,35)||'unknown';
const onSite=location.hostname==='fitness-savtsov.ru' && !single;
const route=()=>$('.view:target,.view:has(:target)')?.id || $('.view.home')?.id || $('.view').id;
function signal(event,extra={}){
 if(!onSite)return;
 const detail=Object.assign({page:route(),source},extra);
 if(typeof window.ym==='function')window.ym(113764360,'reachGoal','start1_'+event,detail);
 if(typeof window.gtag==='function')window.gtag('event','start1_'+event,detail);
}
if(onSite){
 if(typeof window.ym!=='function'){
  const ym=window.ym=function(){(ym.a=ym.a||[]).push(arguments)};ym.l=Date.now();
  const tag=document.createElement('script');tag.async=true;tag.src='https://mc.yandex.ru/metrika/tag.js';
  document.head.appendChild(tag);
  ym(113764360,'init',{clickmap:false,trackLinks:false,accurateTrackBounce:true,webvisor:false});
 }
 const allowed=['utm_source','utm_medium','utm_campaign','utm_content','s'];
 all('a[href]').filter(a=>a.origin===location.origin && a.pathname.startsWith('/start1/') && !a.getAttribute('href').startsWith('#')).forEach(a=>{const url=new URL(a.href);for(const key of allowed){const v=params.get(key);if(v&&/^[\w.-]{1,65}$/.test(v))url.searchParams.set(key,v);}a.href=url.href;});
}
all('[data-product],[data-sample]').forEach(a=>listen(a,'click',()=>signal(a.dataset.product?'product':'sample',{product:a.dataset.product||a.dataset.sample})));
all('[data-method]').forEach(a=>listen(a,'click',()=>signal('contact_click',{method:a.dataset.method})));
signal('view');
if(single){
 const titles={home:document.title,pitanie:'Меню на 30 дней · Михаил Савцов',zal:'Масса без химии · 16 недель · Михаил Савцов'};
 const update=()=>{const page=route();document.title=titles[page]||titles.home;if(['#home','#pitanie','#zal',''].includes(location.hash)){window.scrollTo({top:0,behavior:'instant'});const h=$('#'+page+' h1');if(h){h.tabIndex=-1;h.focus({preventScroll:true});}}};
 listen(window,'hashchange',update);
 if(location.hash)update();
}
async function copy(text,el){
 try{await navigator.clipboard.writeText(text);el.textContent='Скопировано';}
 catch{const box=document.createElement('textarea');box.value=text;box.readOnly=true;box.style.cssText='position:fixed;top:0;left:0;opacity:.01;font-size:16px;';el.after(box);box.select();box.setSelectionRange(0,text.length);let ok=false;try{ok=document.execCommand('copy')}catch{}box.remove();el.textContent=ok?'Скопировано':'Выдели и скопируй текст вручную.\n'+text;}
}
const basket=$('.basket');
if(basket){
 const meals=[['Картофель',250,'г'],['Филе индейки',150,'г'],['Капуста',150,'г'],['Масло для обеда',7,'мл']];
 const rest=[['Творог 5%',150,'г'],['Яйцо',1,'шт.'],['Овсяные хлопья',20,'г'],['Масло для сырников',5,'г'],['Ягоды',50,'г'],['Банан',1,'шт.'],['Кефир 1%',200,'мл'],['Фарш индейки',150,'г'],['Лук',30,'г'],['Томатная паста',20,'г'],['Кабачок',200,'г'],['Сухой рис',20,'г'],['Сметана 15%',20,'г']];
 let servings=2;
 function count(){
  const got=all('input:checked',basket).length;
  $('#shoppingCount').textContent='Есть '+got+' из '+(meals.length+rest.length);
  $('#copyResult').textContent='';
 }
 function paint(id,rows,mult){
  const target=$(id);
  target.replaceChildren();
  rows.forEach(([name,v,u])=>{
   const row=document.createElement('label'),box=document.createElement('input'),label=document.createElement('span'),qty=document.createElement('b');
   row.className='shoppingRow';box.type='checkbox';label.textContent=name;qty.textContent=v*mult+' '+u;
   row.append(box,label,qty);target.append(row);
  });
 }
 paint('#lunchList',meals,servings);paint('#restList',rest,1);count();
 listen(basket,'change',count);
 all('[data-portions]').forEach(btn=>listen(btn,'click',()=>{
  const n=Number(btn.dataset.portions);
  if(servings===n)return;
  servings=n;
  all('[data-portions]').forEach(b=>b.setAttribute('aria-pressed',String(btn===b)));
  paint('#lunchList',meals,n);count();signal('servings',{count:n});
 }));
 listen($('[data-list]'),'click',()=>{
  const pending=all('.shoppingRow',basket).filter(row=>!$('input',row).checked).map(row=>$('span',row).textContent+' — '+$('b',row).textContent);
  if(!pending.length){$('#copyResult').textContent='Всё есть дома. Покупать ничего не нужно.';return;}
  copy('День 10 · '+(servings===2?'два обеда':'один обед')+'\n'+pending.join('\n'),$('#copyResult'));signal('list_copy_click');
 });
}
const phases=all('[data-phase]');
function selectPhase(btn){
 phases.forEach(b=>{const selected=btn===b;b.setAttribute('aria-pressed',String(selected));document.getElementById(b.getAttribute('aria-controls')).hidden=!selected;});
}
if(phases.length){
 selectPhase(phases[0]);
 phases.forEach(b=>listen(b,'click',()=>{selectPhase(b);signal('phase',{phase:Number(b.dataset.phase)+1});}));
}
const range=$('#range');
if(range){
 function change(){
  const n=Number(range.value);
  $('#reps').textContent=n;$('#dec').disabled=n<=8;$('#inc').disabled=n>=12;
  $('#reco').textContent=n===12?'На следующей тренировке — 52,5 кг':'Оставь 50 кг';
  $('#detail').textContent=n===12?'Все три подхода по 12. Если техника осталась чистой, прибавь 2,5 кг и начни с 8 повторений.':'В следующий раз попробуй сделать '+(n+1)+' повторений в третьем подходе.';
 }
 listen(range,'input',change);
 listen(range,'change',()=>signal('diary'));
 for(const el of ['dec','inc'])listen($('#'+el),'click',()=>{range.value=Number(range.value)+(el==='dec'?-1:1);change();signal('diary');});
 change();
}
const modal=$('#notice');
let box,placeholder,prev;
function close(){if(modal.open)modal.close();}
listen($('#close'),'click',close);
listen(modal,'click',e=>{if(e.target===modal)close();});
listen(modal,'close',()=>{
 if(box&&placeholder){placeholder.replaceWith(box);box=null;placeholder=null;}
 prev?.focus({preventScroll:true});
});
listen(window,'hashchange',close);
all('[data-notify]').forEach(trigger=>listen(trigger,'click',ev=>{
 if(typeof modal.showModal!=='function')return;
 ev.preventDefault();
 box=$(trigger.getAttribute('href'));
 prev=trigger;placeholder=document.createComment('contact');
 box.replaceWith(placeholder);$('.slot',modal).append(box);
 modal.setAttribute('aria-labelledby',$('h2',box).id);
 $('.feedback',box).textContent='';
 modal.showModal();signal('interest',{product:trigger.dataset.notify});
}));
all('.copyMessage').forEach(btn=>listen(btn,'click',()=>{const panel=btn.closest('.notify');copy($('.quote',panel).textContent,$('.feedback',panel));}));
})();
