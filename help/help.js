/* Tuduś: pomoc (ładowana dopiero po pierwszym dotknięciu „?”).
   Struktura tematów: help/map.js, teksty: help/pl.js, help/en.js. */
(function(){
'use strict';
var H=window.HELP=window.HELP||{},st={lang:'pl',on:false,y:0,hy:0,q:'',cur:''};
var $=function(id){return document.getElementById(id)};
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function norm(s){return String(s).toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function D(l){return (window.HELPDATA||{})[l]||null}
function txt(id){var d=D(st.lang),t=d&&d.topics&&d.topics[id];if(t)return{t:t,fb:false};var p=D('pl');t=p&&p.topics&&p.topics[id];return t?{t:t,fb:st.lang!=='pl'}:null}
function ui(k){var d=D(st.lang),p=D('pl');return (d&&d.ui&&d.ui[k])||(p&&p.ui&&p.ui[k])||k}
function grp(g){var d=D(st.lang),p=D('pl');return (d&&d.groups&&d.groups[g])||(p&&p.groups&&p.groups[g])||g}
/* mini-znaczniki: akapity po pustej linii, „- ” lista, „1. ” lista numerowana, **pogrubienie**, [[id]] / [[id|etykieta]] */
function ui2(k){try{return typeof tr==='function'?tr(k):k}catch(e){return k}}
function inline(s){return esc(s).replace(/\{\{([^}]+)\}\}/g,function(m,k){return '<b>'+esc(ui2(k.replace(/&amp;/g,'&').replace(/&quot;/g,'"')))+'</b>'}).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\[\[([a-z0-9_-]+)(?:\|([^\]]+))?\]\]/g,function(m,id,lb){var x=txt(id);return '<a href="#'+id+'" data-hl="'+id+'">'+(lb||(x?x.t.q:id))+'</a>'})}
function cfg(){var c=window.HELPCFG||{},l=location,o={app:c.app||'',repo:c.repo||'',mail:c.mail||''};
 if(!o.app){o.app=l.origin+l.pathname.replace(/(test\/)?(index\.html)?$/,'')}
 if(!o.repo){var m=/^([^.]+)\.github\.io$/.exec(l.hostname),seg=l.pathname.split('/')[1];if(m&&seg)o.repo='https://github.com/'+m[1]+'/'+seg}
 return o}
function tok(s){var c=cfg();
 return s.split('\n').filter(function(l){return !(l.indexOf('@mail')>=0&&!c.mail)&&!(/@(repo|issues)/.test(l)&&!c.repo)}).join('\n')
  .replace(/@mail/g,'\u0001m\u0002').replace(/@issues/g,'\u0001i\u0002').replace(/@repo/g,'\u0001r\u0002')}
function untok(h){var c=cfg(),a=function(u,t){return '<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(t)+'</a>'};
 return h.replace(/\u0001m\u0002/g,c.mail?a('mailto:'+c.mail,c.mail):'').replace(/\u0001i\u0002/g,c.repo?a(c.repo.replace(/\/$/,'')+'/issues/new',c.repo.replace(/^https?:\/\//,'').replace(/\/$/,'')+'/issues'):'').replace(/\u0001r\u0002/g,c.repo?a(c.repo,c.repo.replace(/^https?:\/\//,'')):'')}
function body(s){s=tok(String(s));return untok(_body(s))}
function _body(s){return String(s).trim().split(/\n\s*\n/).map(function(b){var L=b.split('\n');
 if(L.every(function(l){return /^- /.test(l)}))return '<ul>'+L.map(function(l){return '<li>'+inline(l.slice(2))+'</li>'}).join('')+'</ul>';
 if(L.every(function(l){return /^\d+\. /.test(l)}))return '<ol>'+L.map(function(l){return '<li>'+inline(l.replace(/^\d+\. /,''))+'</li>'}).join('')+'</ol>';
 if(b.trim()==='@qr')return '<div class="hqr" data-qr="1"></div>';
 return '<p>'+inline(b.replace(/\n/g,' '))+'</p>'}).join('')}
function css(){if($('help-css'))return;var s=document.createElement('style');s.id='help-css';s.textContent=
'body.help-on main,body.help-on #bar{display:none}'+
'#help{margin:8px;padding:12px;padding-bottom:calc(32px + env(safe-area-inset-bottom));border:5px solid var(--fg);border-radius:calc(var(--r-card) + 4px)}'+'#help .hqr{margin:14px auto;max-width:280px;text-align:center}#help .hqr svg{display:block;width:100%;height:auto;border:1px solid var(--ln);border-radius:6px}#help .hqr a{display:block;margin-top:8px;word-break:break-all;font-size:14px}'+
'#help .hs{width:100%;min-height:44px;padding:0 14px;font:inherit;font-size:16px;border:1px solid var(--ln);border-radius:var(--r-btn);background:var(--cd);color:var(--fg);margin-bottom:12px}'+
'#help .hg{margin:18px 0 6px;font-size:13px;color:var(--mu);font-weight:600}'+
'#help details{background:var(--cd);border:1px solid var(--ln);border-radius:var(--r-card);margin-bottom:8px}'+
'#help summary{min-height:48px;padding:12px;cursor:pointer;font-weight:600;list-style:none;display:flex;align-items:center;gap:8px}'+
'#help summary::-webkit-details-marker{display:none}'+
'#help summary::before{content:"›";color:var(--mu);font-size:20px;line-height:1;transition:transform .15s}'+
'#help details[open]>summary::before{transform:rotate(90deg)}'+
'#help .hb{padding:0 14px 12px 14px}#help .hb p,#help .hb ul,#help .hb ol{margin:8px 0}#help .hb ul,#help .hb ol{padding-left:22px}#help .hb li{margin:4px 0}'+
'#help .hb a{color:var(--fg);font-weight:600;text-decoration:underline;text-underline-offset:2px}'+
'#help .hr{margin-top:14px;color:var(--mu);font-size:14px}#help .hr a{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;margin-top:6px;padding:8px 12px;border:1px solid var(--ln);border-radius:var(--r-btn);background:var(--bg);color:var(--fg);text-decoration:none;font-size:15px}#help .hr a::after{content:"›";color:var(--mu);font-size:20px;line-height:1}'+
'#help .hf{font-size:12px;color:var(--mu);margin-left:auto}'+
'#help details.hit{border-color:var(--ac,var(--fg));border-width:2px}'+
'#help .hn{color:var(--mu);text-align:center;margin:32px 12px}';
document.head.appendChild(s)}
function build(){var map=window.HELPMAP||[],last='',h='';
 h+='<input class="hs" id="hsq" type="search" autocomplete="off" placeholder="'+esc(ui('search'))+'" aria-label="'+esc(ui('search'))+'">';
 map.forEach(function(m){var x=txt(m.id);if(!x)return;
  if(m.g!==last){h+='<div class="hg" data-g="'+m.g+'">'+esc(grp(m.g))+'</div>';last=m.g}
  var rel=(m.rel||[]).filter(function(r){return txt(r)}).map(function(r){return '<a href="#'+r+'" data-hl="'+r+'">'+esc(txt(r).t.q)+'</a>'}).join('');
  h+='<details id="h-'+m.id+'" data-s="'+esc(norm(x.t.q+' '+x.t.t+' '+(x.t.tags||'')))+'"><summary>'+esc(x.t.q)+(x.fb?'<span class="hf">[PL]</span>':'')+'</summary><div class="hb">'+body(x.t.t)+(rel?'<div class="hr">'+esc(ui('related'))+rel+'</div>':'')+'</div></details>'});
 h+='<div class="hn" id="hnone" hidden>'+esc(ui('none'))+'</div>';
 $('help').innerHTML=h;drawQR()}
function drawQR(){var els=document.querySelectorAll('#help .hqr');if(!els.length)return;
 var put=function(){var u=cfg().app;els.forEach(function(e){try{var q=window.qrcode(0,'M');q.addData(u);q.make();e.innerHTML=q.createSvgTag({cellSize:4,margin:4,scalable:true,title:u})+'<a href="'+esc(u)+'">'+esc(u)+'</a>'}catch(x){e.textContent=u}})};
 if(window.qrcode)return put();load('help/qr.js',function(ok){if(ok)put();else els.forEach(function(e){e.textContent=cfg().app})})}
function filter(q){st.q=q;var n=norm(q).trim(),w=n?n.split(/\s+/):[],shown=0,hits=[];
 document.querySelectorAll('#help details').forEach(function(d){var ok=w.every(function(x){return d.dataset.s.indexOf(x)>=0});d.hidden=!ok;if(ok){shown++;hits.push(d)}});
 document.querySelectorAll('#help .hg').forEach(function(g){var nx=g.nextElementSibling,any=false;while(nx&&!nx.classList.contains('hg')&&nx.id!=='hnone'){if(!nx.hidden)any=true;nx=nx.nextElementSibling}g.hidden=!any});
 hits.forEach(function(d){d.open=!!n&&hits.length<=3});$('hnone').hidden=shown>0}
function go(id){var d=$('h-'+id);if(!d)return;var s=$('hsq');if(s&&s.value){s.value='';filter('')}
 document.querySelectorAll('#help details.hit').forEach(function(x){x.classList.remove('hit')});
 d.open=true;d.classList.add('hit');st.cur=id;d.scrollIntoView({block:'start'});
 /* nagłówek jest przyklejony: odsuń o jego wysokość */
 var hd=document.querySelector('header');if(hd)scrollBy(0,-(hd.offsetHeight+8))}
function btn(on){var b=$('hq');if(!b)return;b.textContent=on?'←':'?';b.setAttribute('aria-label',ui(on?'back':'title'));b.setAttribute('aria-pressed',on?'true':'false')}
function show(id){st.y=scrollY;document.body.classList.add('help-on');$('help').hidden=false;btn(true);
 if(id)go(id);else scrollTo(0,st.hy||0);st.on=true;
 try{history.pushState({help:1},'')}catch(e){}}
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
function init(){if(inited)return;inited=true;css();
 var sec=document.createElement('section');sec.id='help';sec.hidden=true;var m=$('main');m.parentNode.insertBefore(sec,m.nextSibling);
 sec.addEventListener('input',function(e){if(e.target.id==='hsq')filter(e.target.value)});
 sec.addEventListener('click',function(e){var a=e.target.closest('a[data-hl]');if(a){e.preventDefault();go(a.dataset.hl)}});
 /* zmiana karty lub listy w aplikacji zamyka pomoc bez przywracania przewinięcia */
 document.addEventListener('click',function(e){if(st.on&&e.target.closest&&e.target.closest('.tab,.gear,.ar'))hide(false)},true);
 window.addEventListener('popstate',function(){if(st.on)hide(true,true)})}
/* lang: aktualny język aplikacji, id: opcjonalny temat; wywołanie przy otwartej pomocy zamyka ją (przełącznik) */
H.toggle=function(lang,id,cb){st.lang=lang||'pl';
 if(st.on&&!id){hide(true);return}
 ensure(st.lang,function(ok){if(!ok){cb&&cb(false);return}
  init();if(!st.built||st.builtLang!==st.lang){build();st.built=true;st.builtLang=st.lang;if(st.q)filter(st.q)}
  if(st.on){if(id)go(id)}else show(id);cb&&cb(true)})};
H.version='1';
})();
