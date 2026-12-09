/* Tuduś: Strefa Flow (ładowana dopiero po pierwszym dotknięciu ✦).
   Osobiste zapiski o tym, co pomaga działać. Dane: S.flow = [{id, t, ts, ed?}] (poza kopią zapasową nie wychodzą z telefonu).
   Korzysta z globalnych: S, save, uid, tr, esc, toast, LANG (jak help/help.js). */
(function(){
'use strict';
var F=window.FLOW=window.FLOW||{},st={on:false,y:0,hy:0,q:'',edit:'',del:'',ph:0,shown:50,csv:false},PAGE=50;
var $=function(id){return document.getElementById(id)};
function norm(s){return String(s).toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function fmt(ts){try{return new Date(ts).toLocaleString(LANG==='pl'?'pl-PL':'en-GB',{dateStyle:'medium',timeStyle:'short'})}catch(e){return new Date(ts).toISOString().slice(0,16).replace('T',' ')}}
function ph(i){return [tr('Dobrze mi idzie, gdy…'),tr('Łatwiej zaczynam, kiedy…'),tr('Wciągnęło mnie, bo…'),tr('Pomaga mi, że…'),tr('Zauważyłem, że…')][i]}
var NPH=5;
function list(){return Array.isArray(S.flow)?S.flow:(S.flow=[])}
/* CSV: kolumny id, date, time, hour, weekday (1=pon … 7=nie), created_utc, edited_utc, length, text; od najstarszego; UTF-8 z BOM, CRLF */
function csvCell(v,sep){var s=String(v==null?'':v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;if(s.indexOf('"')>=0||s.indexOf(sep)>=0||/[\r\n]/.test(s))s='"'+s.replace(/"/g,'""')+'"';return s}
function p2(n){return (n<10?'0':'')+n}
function csvText(sep){var rows=[['id','date','time','hour','weekday','created_utc','edited_utc','length','text']];
 list().slice().sort(function(a,b){return a.ts-b.ts}).forEach(function(e){var d=new Date(e.ts);
  rows.push([e.id,d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()),p2(d.getHours())+':'+p2(d.getMinutes()),d.getHours(),d.getDay()||7,d.toISOString(),e.ed?new Date(e.ed).toISOString():'',e.t.length,e.t])});
 return '\uFEFF'+rows.map(function(r){return r.map(function(c){return csvCell(c,sep)}).join(sep)}).join('\r\n')+'\r\n'}
function exportCsv(sep){var n=list().length;if(!n)return;
 var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csvText(sep)],{type:'text/csv;charset=utf-8'}));
 a.download=(IS_TEST?'tudus-test-':'tudus-')+'zapiski-'+today()+'.csv';a.click();
 st.csv=false;renderList();toast(tr('Wyeksportowano zapiski: {n}',{n:n}))}
function css(){if($('flow-css'))return;var s=document.createElement('style');s.id='flow-css';s.textContent=
'body.flow-on main,body.flow-on #bar{display:none}'+
'body.flow-on #fq{background:var(--fg);color:var(--bg);border-color:var(--fg)}'+
'#flow{margin:8px;padding:12px;padding-bottom:calc(32px + env(safe-area-inset-bottom));border:3px solid var(--fg);border-radius:calc(var(--r-card) + 4px)}'+
'#flow .fh{display:flex;align-items:center;gap:8px;margin:0 0 4px;font-size:20px;font-weight:700}'+
'#flow .fi{margin:0 0 12px;color:var(--mu);font-size:14px}'+
'#flow textarea,#flow .fs{width:100%;padding:10px 14px;font:inherit;font-size:16px;border:1px solid var(--ln);border-radius:var(--r-btn);background:var(--cd);color:var(--fg)}'+
'#flow textarea{min-height:92px;resize:vertical;display:block}#flow .fs{min-height:44px;margin:14px 0 10px}'+
'#flow .fb{display:inline-block;min-height:44px;padding:8px 16px;margin:8px 8px 0 0;border:1px solid var(--ln);border-radius:var(--r-btn);background:transparent;color:var(--fg);font:inherit;font-size:15px;cursor:pointer}'+
'#flow .fb.pri{background:var(--fg);color:var(--bg);border-color:var(--fg);font-weight:700}#flow .fb:disabled{opacity:.5;cursor:default}'+
'#flow .fn{margin:12px 0 4px;font-size:13px;color:var(--mu)}'+
'#flow article{background:var(--cd);border:1px solid var(--ln);border-radius:var(--r-card);padding:12px 14px;margin-top:10px}'+
'#flow time{display:block;font-size:13px;color:var(--mu);margin-bottom:6px}#flow .fe{font-size:12px;margin-left:6px}'+
'#flow .ft{white-space:pre-wrap;overflow-wrap:anywhere}'+
'#flow .fk{margin-top:6px}#flow .fk .fb{min-height:44px;font-size:14px;margin-top:4px}'+
'#flow .fa{margin-top:8px;font-size:14px}'+
'#flow .fz{color:var(--mu);text-align:center;margin:28px 12px}'+
'#flow .fn{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#flow .fn .fb{margin:0;padding:6px 12px;font-size:14px}#flow .fc{margin:6px 0 8px;font-size:14px}';
document.head.appendChild(s)}
function entry(e){var d=fmt(e.ts),h='<article data-id="'+e.id+'"><time datetime="'+new Date(e.ts).toISOString()+'">'+esc(d)+(e.ed?'<span class="fe">· '+esc(tr('zmieniono'))+'</span>':'')+'</time>';
 if(st.edit===e.id)return h+'<textarea id="fte" aria-label="'+esc(tr('Napisz zapisek'))+'">'+esc(e.t)+'</textarea><div class="fk"><button class="fb pri" data-f="ok" data-id="'+e.id+'">'+esc(tr('Zapisz zmiany'))+'</button><button class="fb" data-f="no">'+esc(tr('Anuluj'))+'</button></div></article>';
 h+='<div class="ft">'+esc(e.t)+'</div>';
 if(st.del===e.id)return h+'<div class="fa">'+esc(tr('Usunąć ten zapisek na stałe? Nie można tego cofnąć.'))+'</div><div class="fk"><button class="fb pri" data-f="dy" data-id="'+e.id+'">'+esc(tr('Usuń na stałe'))+'</button><button class="fb" data-f="no">'+esc(tr('Anuluj'))+'</button></div></article>';
 return h+'<div class="fk"><button class="fb" data-f="ed" data-id="'+e.id+'" aria-label="'+esc(tr('Edytuj zapisek z {d}',{d:d}))+'">'+esc(tr('Edytuj'))+'</button><button class="fb" data-f="dl" data-id="'+e.id+'" aria-label="'+esc(tr('Usuń zapisek z {d}',{d:d}))+'">'+esc(tr('Usuń'))+'</button></div></article>'}
function items(){var n=norm(st.q).trim(),w=n?n.split(/\s+/):[];return list().slice().sort(function(a,b){return b.ts-a.ts}).filter(function(e){var t=norm(e.t);return w.every(function(x){return t.indexOf(x)>=0})})}
function renderList(){var L=items(),box=$('flst'),n=list().length;if(!box)return;
 var vis=L.slice(0,st.shown),rest=L.length-vis.length;
 box.innerHTML=L.length?vis.map(entry).join('')+(rest>0?'<button class="fb" data-f="more">'+esc(tr('Pokaż starsze zapiski ({n})',{n:rest}))+'</button>':''):'<div class="fz">'+esc(n?tr('Brak wyników'):tr('Na razie pusto. Gdy coś zadziała, zapisz to jednym zdaniem.'))+'</div>';
 $('fcnt').textContent=st.q.trim()?tr('Znaleziono: {n} z {m}',{n:L.length,m:n}):tr('Zapiski: {n}',{n:n});
 $('fcsvb').hidden=!n;$('fcsvc').hidden=!(st.csv&&n);
 if(st.edit){var t=$('fte');if(t){t.focus();t.setSelectionRange(t.value.length,t.value.length)}}}
function build(){st.shown=PAGE;st.csv=false;st.ph=Math.floor(Math.random()*NPH);
 $('flow').innerHTML='<h2 class="fh"><span aria-hidden="true">✦</span> '+esc(tr('Strefa Flow'))+'</h2><p class="fi">'+esc(tr('Zapisuj tu, co ci pomaga działać. Data i godzina zapisują się same.'))+'</p>'
  +'<textarea id="fnew" aria-label="'+esc(tr('Napisz zapisek'))+'" placeholder="'+esc(ph(st.ph))+'" maxlength="1000"></textarea>'
  +'<button class="fb pri" id="fadd" data-f="add" disabled>'+esc(tr('Zapisz'))+'</button>'
  +'<input class="fs" id="fsq" type="search" autocomplete="off" placeholder="'+esc(tr('Szukaj w zapiskach'))+'" aria-label="'+esc(tr('Szukaj w zapiskach'))+'">'
  +'<div class="fn"><span id="fcnt"></span> <button class="fb" id="fcsvb" data-f="csv" hidden>'+esc(tr('Eksportuj CSV'))+'</button></div>'
  +'<div class="fc" id="fcsvc" hidden><div>'+esc(tr('Separator pól w pliku CSV:'))+'</div><button class="fb pri" data-f="csvgo" data-sep=",">'+esc(tr('Przecinek (Arkusze Google, Python)'))+'</button><button class="fb pri" data-f="csvgo" data-sep=";">'+esc(tr('Średnik (polski Excel)'))+'</button><div class="fi">'+esc(tr('To zwykły plik tekstowy, niezaszyfrowany.'))+'</div></div>'
  +'<div id="flst"></div>';
 renderList()}
function btn(on){var b=$('fq');if(!b)return;b.textContent=on?'←':'✦';b.setAttribute('aria-label',on?tr('Wróć do aplikacji'):tr('Strefa Flow'));b.setAttribute('aria-pressed',on?'true':'false')}
function pushH(){try{var h=history.state;if(h&&(h.help||h.flow))history.replaceState({flow:1},'');else history.pushState({flow:1},'')}catch(e){}}
function show(){if(window.HELP&&HELP.isOpen&&HELP.isOpen())HELP.close();
 st.y=scrollY;document.body.classList.add('flow-on');$('flow').hidden=false;btn(true);st.on=true;scrollTo(0,st.hy||0);pushH()}
function hide(restore,silent){if(!st.on)return;st.hy=scrollY;st.on=false;document.body.classList.remove('flow-on');$('flow').hidden=true;btn(false);
 if(restore)scrollTo(0,st.y||0);
 if(!silent){try{if(history.state&&history.state.flow)history.back()}catch(e){}}}
var inited=false;
function init(){if(inited)return;inited=true;css();
 var sec=document.createElement('section');sec.id='flow';sec.hidden=true;var m=$('main');m.parentNode.insertBefore(sec,m.nextSibling);
 sec.addEventListener('input',function(e){var t=e.target;
  if(t.id==='fnew'){$('fadd').disabled=!t.value.trim()}
  else if(t.id==='fsq'){st.q=t.value;st.edit='';st.del='';st.shown=PAGE;renderList()}});
 sec.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-f]');if(!b)return;e.preventDefault();var f=b.dataset.f,id=b.dataset.id,L=list(),x;
  if(f==='add'){var v=$('fnew').value.trim();if(!v)return;L.push({id:uid(),t:v.slice(0,1000),ts:Date.now()});save();$('fnew').value='';b.disabled=true;st.ph=(st.ph+1)%NPH;$('fnew').placeholder=ph(st.ph);renderList();toast(tr('Zapisek zapisany'));return}
  if(f==='more'){st.shown+=PAGE;renderList();return}
  if(f==='csv'){st.csv=!st.csv;renderList();return}
  if(f==='csvgo'){exportCsv(b.dataset.sep);return}
  if(f==='ed'){st.edit=id;st.del='';renderList();return}
  if(f==='dl'){st.del=id;st.edit='';renderList();return}
  if(f==='no'){st.edit='';st.del='';renderList();return}
  if(f==='ok'){x=L.find(function(q){return q.id===id});var nv=($('fte').value||'').trim();if(x&&nv){if(nv!==x.t){x.t=nv.slice(0,1000);x.ed=Date.now();save()}st.edit='';renderList();toast(tr('Zmiany zapisane'))}return}
  if(f==='dy'){S.flow=L.filter(function(q){return q.id!==id});save();st.del='';renderList();toast(tr('Zapisek usunięty'));return}});
 document.addEventListener('click',function(e){if(st.on&&e.target.closest&&e.target.closest('.tab,.gear,.ar'))hide(false)},true);
 window.addEventListener('popstate',function(){if(st.on)hide(true,true)})}
/* przełącznik ✦ / ←; lang: aktualny język (komunikaty biorą tr z aplikacji) */
F.toggle=function(lang,cb){if(st.on){hide(true);return}
 init();if(!$('flst')||st.rebuild!==LANG){build();st.rebuild=LANG}else renderList();show();cb&&cb(true)};
F.csv=csvText;
F.close=function(){hide(false,true)};
F.isOpen=function(){return st.on};
F.version='1';
})();
