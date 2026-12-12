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
 if(!$('#calculator')&&typeof window.ym!=='function'){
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
all('[data-checkout]').forEach(a=>listen(a,'click',()=>{
 if(a.getAttribute('href')!=='#calc')signal('checkout_click',{product:a.dataset.checkout});
}));
signal('view');
if(single){
 const titles={home:document.title,pitanie:'100 вариантов меню · Михаил Савцов',zal:'Масса без химии · 16 недель · Михаил Савцов'};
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
 const meals=[['Картофель',250,'г'],['Филе индейки',150,'г'],['Капуста',150,'г'],['Масло для обеда',7,'г']];
 const rest=[['Творог 5%',150,'г'],['Яйцо',1,'шт.'],['Овсяные хлопья',20,'г'],['Масло для сырников',5,'г'],['Ягоды',50,'г'],['Банан без кожуры',120,'г'],['Кефир 1%',200,'мл'],['Фарш индейки',150,'г'],['Лук',30,'г'],['Томатная паста',20,'г'],['Кабачок',200,'г'],['Сухой рис',20,'г'],['Сметана 15%',20,'г']];
 let servings=2;
 function count(){
  const got=all('input:checked',basket).length;
  $('#shoppingCount').textContent='Есть '+got+' из '+all('.shoppingRow',basket).length;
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
const form=$('#calculator');
if(form){
 const buy=$('[data-checkout="pitanie"]'),message=$('#notify-pitanie .quote'),baseMsg=message.textContent;
 const offers=all('#notify-pitanie a[data-method]'),initialLinks=offers.map(a=>a.href.split('?')[0]);
 const menuText=$('#mealInfo').innerHTML, box=$('#outcome'),chosen=$('#chosen-pitanie');
 const demo={1400:[1488,120,50,132],1600:[1673,127,52,166],1800:[1869,132,72,168],2000:[2073,145,79,190]};
 const additions=[['Гречка (сухая)',60,'г'],['Грецкие орехи',30,'г'],['Цельнозерновой хлеб',50,'г'],['Сыр 30%',30,'г']];
 const basicTitle=$('#mealHeading').textContent,recipe=$('#dayExtras'),jump=$('.jump',form);
 const fmt=x=>Math.round(x).toLocaleString('ru-RU');
 const read=id=>{const str=$(id,form).value.trim().replace(',','.');return /^\d{1,3}([.]\d)?$/.test(str)?Number(str):NaN};
 const updateLinks=txt=>{message.textContent=txt;offers.forEach((a,i)=>a.href=initialLinks[i]+'?text='+encodeURIComponent(txt));};
 const codeFor=level=>'М-'+level;
 const claimText=level=>baseMsg.replace('питания.', 'питания. Код меню '+codeFor(level)+'.');
 let pending='';
 try{pending=sessionStorage.getItem('menu_checkout')||'';}catch{}
 if(!['1400','1600','1800','2000'].includes(pending))pending='';
 if(pending)updateLinks(claimText(pending));
 const confirm=$('[type="submit"]',form);
 confirm.disabled=false;
 function resetMenu(){
  box.textContent='';box.className='';jump.hidden=true;
  if(!chosen.hidden){
   chosen.hidden=true;chosen.textContent='';updateLinks(pending?claimText(pending):baseMsg);
   buy.href='#calc';buy.removeAttribute('target');buy.removeAttribute('rel');delete buy.dataset.level;buy.textContent='Подобрать калорийность';
   $('#mealHeading').textContent=basicTitle;$('#mealInfo').innerHTML=menuText;
   recipe.hidden=true;recipe.replaceChildren();paint('#restList',rest,1);count();
  }
 }
 function note(txt){box.className='calwarn';box.textContent=txt;}
 listen(buy,'click',()=>{
  if(!buy.dataset.level)return;
  pending=buy.dataset.level;
  try{sessionStorage.setItem('menu_checkout',pending);}catch{}
 });
 listen(form,'input',resetMenu);
 listen(form,'change',resetMenu);
 listen(form,'submit',e=>{
  e.preventDefault();resetMenu();
  const age=read('#years'),height=read('#height'),weight=read('#weight'),activity=Number($('#activity').value);
  if(!Number.isInteger(age)||!Number.isFinite(height)||!Number.isFinite(weight)||![1.2,1.375,1.55].includes(activity))return note('Заполни возраст, рост и вес цифрами и выбери активность. Вес можно указать с запятой.');
  if(age<19||age>64)return note('Этот подбор рассчитан только на женщин 19–64 лет. Универсальный вариант здесь не подойдёт.');
  if(height<120||height>225||weight<32||weight>250)return note('Проверь рост в сантиметрах и вес в килограммах. За пределами диапазона этого расчёта меню не подбираем.');
  if(!$('#eligible').checked)return note('Проверь условия подбора. Если они тебе не подходят, рацион лучше обсудить со специалистом.');
  const bmi=weight/((height/100)**2);
  if(bmi<25||bmi>=40)return note('Для таких параметров я не предлагаю готовый рацион со сниженной калорийностью. Лучше обсудить цель и питание индивидуально со специалистом.');
  const daily=(10*weight+6.25*height-5*age-161)*activity;
  const target=daily*.8;
  if(target<1400||target>2000)return note('Расчёт за пределами готовых вариантов. Вместо округления до крайнего значения лучше подобрать питание индивидуально.');
  const level=Math.round(target/200)*200, label=fmt(level)+' ккал';
  const extra=additions.slice(0,[0,1,2,4][(level-1400)/200]);
  const [kcal,protein,fat,carbs]=demo[level];
  const intro=document.createElement('span'),title=document.createElement('strong'),explain=document.createElement('span');
  intro.textContent='Оценка по параметрам — '+fmt(target)+' ккал в день.';
  title.textContent='Твой вариант · '+label;
  explain.textContent='Это среднее по 100 меню. Например, в десятый день получится '+fmt(kcal)+' ккал. Состав и список покупок обновились.';
  box.className='calpass';box.append(intro,title,explain);jump.hidden=false;
  $('#mealHeading').textContent='Твой день · '+fmt(kcal)+' ккал';
  $('#mealInfo').textContent='Пример из комплекта на '+label+'. Белки — '+protein+' г, жиры — '+fat+' г, углеводы — '+carbs+' г. Открой блюдо, чтобы увидеть рецепт.';
  if(extra.length){
   recipe.hidden=false;
   const title=document.createElement('h3');title.textContent='Ещё в твоём дне';recipe.append(title);
   extra.forEach(([item,n,u])=>{const line=document.createElement('p');line.textContent=item+' — '+n+' '+u;recipe.append(line);});
  }
  paint('#restList',rest.concat(extra),1);count();
  chosen.hidden=false;chosen.textContent='Код меню '+codeFor(level)+' · '+label+' в среднем';
  buy.href=buy.dataset.payUrl;buy.target='_blank';buy.rel='noopener noreferrer';buy.dataset.level=level;buy.textContent='Купить меню на '+label;
  updateLinks(claimText(level));
 });
}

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
const tasteButtons=all('[data-taste]');
function showTaste(btn){
 tasteButtons.forEach(b=>{const selected=b===btn;b.setAttribute('aria-pressed',String(selected));document.getElementById(b.getAttribute('aria-controls')).hidden=!selected;});
}
if(tasteButtons.length){
 showTaste(tasteButtons[0]);
 tasteButtons.forEach(b=>listen(b,'click',()=>{showTaste(b);signal('taste',{choice:Number(b.dataset.taste)+1});}));
}
if(onSite && 'IntersectionObserver' in window){
 const obs=new IntersectionObserver(items=>items.forEach(item=>{if(item.isIntersecting){signal('price_view');obs.unobserve(item.target);}}),{threshold:0.65});
 all('.price').forEach(node=>obs.observe(node));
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
 if(trigger.getAttribute('href')==='#calc'||typeof modal.showModal!=='function')return;
 ev.preventDefault();
 box=$(trigger.getAttribute('href'));
 prev=trigger;placeholder=document.createComment('contact');
 box.replaceWith(placeholder);$('.slot',modal).append(box);
 modal.setAttribute('aria-labelledby',$('h2',box).id);
 $('.feedback',box).textContent='';
 modal.showModal();signal('delivery_open',{product:trigger.dataset.notify});
}));
all('.copyMessage').forEach(btn=>listen(btn,'click',()=>{const panel=btn.closest('.notify');copy($('.quote',panel).textContent,$('.feedback',panel));}));
})();
