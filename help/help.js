/* Tuduś: pomoc (ładowana dopiero po pierwszym dotknięciu „?”).
   Struktura tematów: help/map.js, teksty: help/pl.js, help/en.js. */
(function(){
'use strict';
var H=window.HELP=window.HELP||{},st={lang:'pl',on:false,y:0,hy:0,q:'',cur:'',read:null,paths:[],path:[],confirm:false};
H.readDelay=4000;
var $=function(id){return document.getElementById(id)};
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function norm(s){return String(s).toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function D(l){return (window.HELPDATA||{})[l]||null}
function txt(id){var d=D(st.lang),t=d&&d.topics&&d.topics[id];if(t)return{t:t,fb:false};var p=D('pl');t=p&&p.topics&&p.topics[id];return t?{t:t,fb:st.lang!=='pl'}:null}
function ui(k,p){var d=D(st.lang),q=D('pl'),s=(d&&d.ui&&d.ui[k])||(q&&q.ui&&q.ui[k])||k;if(p)for(var x in p)s=s.split('{'+x+'}').join(p[x]);return s}
function grp(g){var d=D(st.lang),p=D('pl');return (d&&d.groups&&d.groups[g])||(p&&p.groups&&p.groups[g])||g}
function title(id){var x=txt(id);return x?x.t.q:id}
/* przeczytane tematy: osobny klucz, poza kopią zapasową; wersja testowa ma własny */
function skey(){return /\/test\//.test(location.pathname)?'kanban-help-test':'kanban-help'}
function loadRead(){var o={};try{var v=JSON.parse(localStorage.getItem(skey())||'[]');if(Array.isArray(v))v.forEach(function(i){o[i]=1})}catch(e){}return o}
function saveRead(){try{localStorage.setItem(skey(),JSON.stringify(Object.keys(st.read)))}catch(e){}}
function mkPaths(){var m=window.HELPMAP||[],by={},ps=[];m.forEach(function(e){by[e.id]=e});
 m.forEach(function(e){if(!e.start)return;var p=[],seen={},c=e;while(c&&!seen[c.id]){seen[c.id]=1;if(txt(c.id))p.push(c.id);c=c.next?by[c.next]:null}if(p.length)ps.push(p)});return ps}
function pathOf(id){for(var i=0;i<st.paths.length;i++){var k=st.paths[i].indexOf(id);if(k>=0)return{k:k,n:st.paths[i].length}}return null}
function ui2(k){try{return typeof tr==='function'?tr(k):k}catch(e){return k}}
/* mini-znaczniki: akapity po pustej linii, „- ” lista, „1. ” lista numerowana, **pogrubienie**, {{nazwa z interfejsu}}, [[id]] / [[id|etykieta]], @qr */
function inline(s){return esc(s).replace(/\{\{([^}]+)\}\}/g,function(m,k){return '<b>'+esc(ui2(k.replace(/&amp;/g,'&').replace(/&quot;/g,'"')))+'</b>'}).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\[\[([a-z0-9_-]+)(?:\|([^\]]+))?\]\]/g,function(m,id,lb){return '<a href="#'+id+'" data-hl="'+id+'">'+(lb||esc(title(id)))+'</a>'})}
function cfg(){var c=window.HELPCFG||{},l=location,o={app:c.app||'',repo:c.repo||'',mail:c.mail||''};
 if(!o.app){o.app=l.origin+l.pathname.replace(/(test\/)?(index\.html)?$/,'')}
 if(!o.repo){var m=/^([^.]+)\.github\.io$/.exec(l.hostname),seg=l.pathname.split('/')[1];if(m&&seg)o.repo='https://github.com/'+m[1]+'/'+seg}
 return o}
function tok(s){var c=cfg();
 return s.split('\n').filter(function(l){return !(l.indexOf('@mail')>=0&&!c.mail)&&!(/@(repo|issues)/.test(l)&&!c.repo)}).join('\n')
  .replace(/@mail/g,'\u0001m\u0002').replace(/@issues/g,'\u0001i\u0002').replace(/@repo/g,'\u0001r\u0002')}
function untok(h){var c=cfg(),a=function(u,t){return '<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(t)+'</a>'};
 return h.replace(/\u0001m\u0002/g,c.mail?a('mailto:'+c.mail,c.mail):'').replace(/\u0001i\u0002/g,c.repo?a(c.repo.replace(/\/$/,'')+'/issues/new',c.repo.replace(/^https?:\/\//,'').replace(/\/$/,'')+'/issues'):'').replace(/\u0001r\u0002/g,c.repo?a(c.repo,c.repo.replace(/^https?:\/\//,'')):'')}
function body(s){return untok(_body(tok(String(s))))}
function _body(s){return String(s).trim().split(/\n\s*\n/).map(function(b){var L=b.split('\n');
 if(L.every(function(l){return /^- /.test(l)}))return '<ul>'+L.map(function(l){return '<li>'+inline(l.slice(2))+'</li>'}).join('')+'</ul>';
 if(L.every(function(l){return /^\d+\. /.test(l)}))return '<ol>'+L.map(function(l){return '<li>'+inline(l.replace(/^\d+\. /,''))+'</li>'}).join('')+'</ol>';
 if(b.trim()==='@qr')return '<div class="hqr" data-qr="1"></div>';
 return '<p>'+inline(b.replace(/\n/g,' '))+'</p>'}).join('')}
function css(){if($('help-css'))return;var s=document.createElement('style');s.id='help-css';s.textContent=
'body.help-on main,body.help-on #bar{display:none}'+
'#help{margin:8px;padding:12px;padding-bottom:calc(32px + env(safe-area-inset-bottom));border:5px solid var(--fg);border-radius:calc(var(--r-card) + 4px)}'+
'#help .hqr{margin:14px auto;max-width:280px;text-align:center}#help .hqr svg{display:block;width:100%;height:auto;border:1px solid var(--ln);border-radius:6px}#help .hqr a{display:block;margin-top:8px;word-break:break-all;font-size:14px}'+
'#help .hprog{margin-bottom:14px}#help .hpt{font-size:14px;color:var(--mu);margin-bottom:6px}#help .hpb{height:8px;border-radius:4px;background:var(--ln);overflow:hidden}#help .hpb i{display:block;height:100%;background:var(--fg)}'+
'#help .hcont{display:block;width:100%;min-height:48px;margin-top:10px;padding:8px 14px;border:0;border-radius:var(--r-btn);background:var(--fg);color:var(--bg);font:inherit;font-weight:700;cursor:pointer}'+
'#help .hdone{margin-top:10px;font-weight:600}#help .hclr,#help .hclr2{min-height:44px;margin-top:6px;margin-right:8px;padding:6px 12px;border:1px solid var(--ln);border-radius:var(--r-btn);background:transparent;color:var(--mu);font:inherit;font-size:14px;cursor:pointer}#help .hask{margin-top:8px;font-size:14px}'+
'#help .hs{width:100%;min-height:44px;padding:0 14px;font:inherit;font-size:16px;border:1px solid var(--ln);border-radius:var(--r-btn);background:var(--cd);color:var(--fg);margin-bottom:12px}'+
'#help .hg{margin:18px 0 6px;font-size:13px;color:var(--mu);font-weight:600}#help .hgc{margin-left:6px;font-weight:400}'+
'#help details{background:var(--cd);border:1px solid var(--ln);border-radius:var(--r-card);margin-bottom:8px}'+
'#help summary{min-height:48px;padding:12px;cursor:pointer;font-weight:600;list-style:none;display:flex;align-items:center;gap:8px}'+
'#help summary::-webkit-details-marker{display:none}'+
'#help summary::before{content:"›";color:var(--mu);font-size:20px;line-height:1;transition:transform .15s}'+
'#help details[open]>summary::before{transform:rotate(90deg)}'+
'#help .hck{flex:none;width:1.1em;text-align:center}#help details.read .hck::before{content:"✓";font-weight:700}#help details.read .ht{color:var(--mu);font-weight:500}'+
'#help .hsr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}'+
'#help .hb{padding:0 14px 12px 14px}#help .hb p,#help .hb ul,#help .hb ol{margin:8px 0}#help .hb ul,#help .hb ol{padding-left:22px}#help .hb li{margin:4px 0}'+
'#help .hb a{color:var(--fg);font-weight:600;text-decoration:underline;text-underline-offset:2px}'+
'#help .hstep{font-size:13px;color:var(--mu);margin-bottom:4px}'+
'#help .hback{margin:0 0 10px}#help .hbk{min-height:44px;padding:6px 14px;border:1px solid var(--fg);border-radius:var(--r-pill);background:transparent;color:var(--fg);font:inherit;font-size:14px;font-weight:600;cursor:pointer}'+
'#help .hsee{margin-top:14px;font-size:14px;color:var(--mu)}#help .hb a.hchip{display:inline-flex;align-items:center;min-height:40px;margin:6px 8px 0 0;padding:6px 14px;border:1px dashed var(--mu);border-radius:var(--r-pill);font-size:14px;font-weight:500;text-decoration:none}#help .hchip::before{content:"↪";margin-right:6px}'+
'#help .hfoot{margin-top:14px;display:flex;flex-direction:column;gap:8px}'+
'#help .hnext{min-height:48px;padding:8px 14px;border:0;border-radius:var(--r-btn);background:var(--fg);color:var(--bg);font:inherit;font-weight:700;cursor:pointer}'+
'#help .hmark{min-height:44px;padding:6px 14px;border:1px solid var(--ln);border-radius:var(--r-btn);background:transparent;color:var(--mu);font:inherit;font-size:14px;cursor:pointer}'+
'#help .hf{font-size:12px;color:var(--mu);margin-left:auto}'+
'#help details.hit{border-color:var(--ac,var(--fg));border-width:2px}'+
'#help .hn{color:var(--mu);text-align:center;margin:32px 12px}';
document.head.appendChild(s)}
function build(){var map=window.HELPMAP||[],last='',h='';st.paths=mkPaths();st.path=[].concat.apply([],st.paths);
 h+='<div class="hprog" id="hprog"><div class="hpt" id="hpt"></div><div class="hpb"><i id="hpi"></i></div><div id="hpa"></div></div>';
 h+='<input class="hs" id="hsq" type="search" autocomplete="off" placeholder="'+esc(ui('search'))+'" aria-label="'+esc(ui('search'))+'">';
 map.forEach(function(m){var x=txt(m.id);if(!x)return;
  if(m.g!==last){h+='<div class="hg" data-g="'+m.g+'"><span>'+esc(grp(m.g))+'</span><span class="hgc"></span></div>';last=m.g}
  var po=pathOf(m.id),
   rel=(m.rel||[]).filter(function(r){return r!==m.next&&txt(r)}).map(function(r){return '<a class="hchip" href="#'+r+'" data-hl="'+r+'">'+esc(title(r))+'</a>'}).join('');
  h+='<details id="h-'+m.id+'" data-s="'+esc(norm(x.t.q+' '+x.t.t+' '+(x.t.tags||'')))+'"><summary><span class="hck" aria-hidden="true"></span><span class="ht">'+esc(x.t.q)+'</span><span class="hsr"></span>'+(x.fb?'<span class="hf">[PL]</span>':'')+'</summary><div class="hb">'
   +(po?'<div class="hstep">'+esc(ui('step',{n:po.k+1,m:po.n}))+'</div>':'')
   +'<div class="hback" hidden></div>'+body(x.t.t)
   +(rel?'<div class="hsee">'+esc(ui('seeAlso'))+':<div>'+rel+'</div></div>':'')
   +'<div class="hfoot">'+(m.next&&txt(m.next)?'<button class="hnext" data-next="'+m.next+'">'+esc(ui('next',{t:title(m.next)}))+'</button>':'')+'<button class="hmark" data-mark="'+m.id+'" aria-pressed="false"></button></div></div></details>'});
 h+='<div class="hn" id="hnone" hidden>'+esc(ui('none'))+'</div>';
 $('help').innerHTML=h;drawQR();refresh()}
function refresh(){var map=window.HELPMAP||[],tot=0,rd=0,g={};
 map.forEach(function(m){var d=$('h-'+m.id);if(!d)return;var r=!!st.read[m.id];tot++;if(r)rd++;
  d.classList.toggle('read',r);d.querySelector('.hsr').textContent=r?' ('+ui('readTag')+')':'';
  var mk=d.querySelector('.hmark');mk.textContent=ui(r?'markUnread':'markRead');mk.setAttribute('aria-pressed',r?'true':'false');
  var o=g[m.g]||(g[m.g]={n:0,r:0});o.n++;if(r)o.r++});
 document.querySelectorAll('#help .hg').forEach(function(e){var o=g[e.dataset.g];if(o)e.querySelector('.hgc').textContent=o.r+'/'+o.n});
 $('hpt').textContent=ui('progress',{n:rd,m:tot});$('hpi').style.width=(tot?Math.round(100*rd/tot):0)+'%';
 var nx=null;for(var i=0;i<st.path.length;i++)if(!st.read[st.path[i]]){nx=st.path[i];break}
 var a='';if(nx)a+='<button class="hcont" data-cont="'+nx+'">'+esc(ui('cont',{t:title(nx)}))+'</button>';else if(st.path.length)a+='<div class="hdone">'+esc(ui('pathDone'))+'</div>';
 if(rd>0){if(st.confirm)a+='<div class="hask">'+esc(ui('clearAsk'))+'</div><button class="hclr2" data-clr="yes">'+esc(ui('clearYes'))+'</button><button class="hclr2" data-clr="no">'+esc(ui('clearNo'))+'</button>';else a+='<button class="hclr" data-clr="ask">'+esc(ui('clear'))+'</button>'}
 $('hpa').innerHTML=a}
function markRead(id,on){if(on===false)delete st.read[id];else st.read[id]=1;saveRead();refresh()}
function drawQR(){var els=document.querySelectorAll('#help .hqr');if(!els.length)return;
 var put=function(){var u=cfg().app;els.forEach(function(e){try{var q=window.qrcode(0,'M');q.addData(u);q.make();e.innerHTML=q.createSvgTag({cellSize:4,margin:4,scalable:true,title:u})+'<a href="'+esc(u)+'">'+esc(u)+'</a>'}catch(x){e.textContent=u}})};
 if(window.qrcode)return put();load('help/qr.js',function(ok){if(ok)put();else els.forEach(function(e){e.textContent=cfg().app})})}
function filter(q){st.q=q;var n=norm(q).trim(),w=n?n.split(/\s+/):[],shown=0,hits=[];
 document.querySelectorAll('#help details').forEach(function(d){var ok=w.every(function(x){return d.dataset.s.indexOf(x)>=0});d.hidden=!ok;if(ok){shown++;hits.push(d)}});
 document.querySelectorAll('#help .hg').forEach(function(g){var nx=g.nextElementSibling,any=false;while(nx&&!nx.classList.contains('hg')&&nx.id!=='hnone'){if(!nx.hidden)any=true;nx=nx.nextElementSibling}g.hidden=!any});
 hits.forEach(function(d){var want=!!n&&hits.length<=3;if(want&&!d.open)d.dataset.auto='1';d.open=want});$('hnone').hidden=shown>0}
/* skok do tematu; from = temat, z którego przyszedłeś (pokazuje pasek „Wróć do”) */
function go(id,from){var d=$('h-'+id);if(!d)return;var s=$('hsq');if(s&&s.value){s.value='';filter('')}
 document.querySelectorAll('#help details.hit').forEach(function(x){x.classList.remove('hit')});
 document.querySelectorAll('#help .hback').forEach(function(b){b.hidden=true;b.innerHTML=''});
 d.hidden=false;d.open=true;d.classList.add('hit');
 if(from&&from!==id&&txt(from)){var b=d.querySelector('.hback');b.hidden=false;b.innerHTML='<button class="hbk" data-hl="'+from+'">← '+esc(ui('backTo',{t:title(from)}))+'</button>'}
 st.cur=id;d.scrollIntoView({block:'start'});
 var hd=document.querySelector('header');if(hd)scrollBy(0,-(hd.offsetHeight+8))}
function btn(on){var b=$('hq');if(!b)return;b.textContent=on?'←':'?';b.setAttribute('aria-label',ui(on?'back':'title'));b.setAttribute('aria-pressed',on?'true':'false')}
function show(id){if(window.FLOW&&FLOW.isOpen&&FLOW.isOpen())FLOW.close();
 st.y=scrollY;document.body.classList.add('help-on');$('help').hidden=false;btn(true);
 if(id)go(id);else scrollTo(0,st.hy||0);st.on=true;
 try{var h=history.state;if(h&&(h.help||h.flow))history.replaceState({help:1},'');else history.pushState({help:1},'')}catch(e){}}
function hide(restore,fromPop){if(!st.on)return;st.hy=scrollY;st.on=false;document.body.classList.remove('help-on');$('help').hidden=true;btn(false);
 if(restore)scrollTo(0,st.y||0);
 if(!fromPop){try{if(history.state&&history.state.help)history.back()}catch(e){}}}
function load(src,cb){var s=document.createElement('script');s.src=src;s.onload=function(){cb(true)};s.onerror=function(){cb(false)};document.head.appendChild(s)}
function ensure(lang,cb){
 var steps=[['help/map.js',function(){return !!window.HELPMAP},true],['help/pl.js',function(){return !!D('pl')},true]];
 if(lang!=='pl')steps.push(['help/'+lang+'.js',function(){return !!D(lang)},false]);
 var i=0;(function nx(){if(i>=steps.length)return cb(true);var s=steps[i++];
  if(s[1]())return nx();
  load(s[0],function(ok){if(!ok&&s[2])return cb(false);nx()})})()}
var inited=false;
function init(){if(inited)return;inited=true;css();st.read=loadRead();
 var sec=document.createElement('section');sec.id='help';sec.hidden=true;var m=$('main');m.parentNode.insertBefore(sec,m.nextSibling);
 sec.addEventListener('input',function(e){if(e.target.id==='hsq')filter(e.target.value)});
 sec.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-hl],[data-next],[data-mark],[data-cont],[data-clr]');if(!t)return;e.preventDefault();
  if(t.dataset.next){var cd=t.closest('details'),cid=cd.id.slice(2);markRead(cid,true);cd.open=false;go(t.dataset.next);return}
  if(t.dataset.mark){markRead(t.dataset.mark,!st.read[t.dataset.mark]);return}
  if(t.dataset.cont){go(t.dataset.cont);return}
  if(t.dataset.clr){var c=t.dataset.clr;if(c==='ask')st.confirm=true;else{st.confirm=false;if(c==='yes'){st.read={};saveRead()}}refresh();return}
  if(t.dataset.hl){go(t.dataset.hl,t.classList.contains('hbk')?null:(t.closest('details')||{id:''}).id.slice(2))}});
 /* przeczytane: temat rozwinięty i otwarty co najmniej H.readDelay ms (samo rozwinięcie przez wyszukiwarkę się nie liczy) */
 sec.addEventListener('toggle',function(e){var d=e.target;if(!d||d.tagName!=='DETAILS')return;
  if(d.open){if(d.dataset.auto){delete d.dataset.auto;return}clearTimeout(d._t);d._t=setTimeout(function(){if(d.open&&!st.read[d.id.slice(2)])markRead(d.id.slice(2),true)},H.readDelay)}else clearTimeout(d._t)},true);
 sec.addEventListener('focusin',function(e){var d=e.target.closest&&e.target.closest('details');if(d&&d.id)st.cur=d.id.slice(2)});
 /* zmiana karty lub listy w aplikacji zamyka pomoc bez przywracania przewinięcia */
 document.addEventListener('click',function(e){if(st.on&&e.target.closest&&e.target.closest('.tab,.gear,.ar'))hide(false)},true);
 window.addEventListener('popstate',function(){if(st.on)hide(true,true)})}
/* lang: aktualny język aplikacji, id: opcjonalny temat; wywołanie przy otwartej pomocy zamyka ją (przełącznik) */
H.toggle=function(lang,id,cb){st.lang=lang||'pl';
 if(st.on&&!id){hide(true);return}
 ensure(st.lang,function(ok){if(!ok){cb&&cb(false);return}
  init();if(!st.built||st.builtLang!==st.lang){build();st.built=true;st.builtLang=st.lang;if(st.q)filter(st.q)}
  if(st.on){if(id)go(id)}else show(id);cb&&cb(true)})};
H.close=function(){hide(false,true)};
H.isOpen=function(){return st.on};
H.version='2';
})();
