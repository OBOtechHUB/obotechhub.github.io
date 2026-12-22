/* Nota spese (OBO Hub, solo amministratore) — app.js
   Parte solo dopo il controllo dell'accesso (accesso.js chiama window.avviaNotaSpese(sb) con il client Supabase).
   Dati: localStorage (sempre) + database di OBO Hub, tabella app_ns_versione (SQL 26): ogni salvataggio è una
   nuova versione, le vecchie restano. Modello Excel: nel database (mai nel repository), copia sul dispositivo. */
window.avviaNotaSpese=function(sb){
const MESI=['GENNAIO','FEBBRAIO','MARZO','APRILE','MAGGIO','GIUGNO','LUGLIO','AGOSTO','SETTEMBRE','OTTOBRE','NOVEMBRE','DICEMBRE'];
const TYPES=[
 {k:'pedaggio',l:'Pedaggio / parcheggio',s:'Pedaggio',c:'F'},
 {k:'treno',l:'Treno / aereo',s:'Treno / aereo',c:'G'},
 {k:'taxi',l:'Taxi / mezzi urbani',s:'Taxi',c:'H'},
 {k:'colazione',l:'Colazione',s:'Colazione',c:'I'},
 {k:'pranzo',l:'Pranzo',s:'Pranzo',c:'J',meal:1},
 {k:'cena',l:'Cena',s:'Cena',c:'K',meal:1},
 {k:'albergo',l:'Albergo',s:'Albergo',c:'L'},
 {k:'rappr',l:'Rappresentanza',s:'Rappresentanza',c:'M',sr:'R'},
 {k:'altre',l:'Altre spese',s:'Altro',c:'N',sr:'A'},
 {k:'telepass',l:'Telepass (riga 17)',s:'Telepass',c:'G',t17:1}];
const GG=['dom','lun','mar','mer','gio','ven','sab'];
const aperte=new Set();let soloCtrl=false;
const TT=Object.fromEntries(TYPES.map(t=>[t.k,t]));
const COLS=['F','G','H','I','J','K','L','M','N'];
const K_DATA='notaSpese.v2',K_OLD='notaSpese.v1',K_UI='notaSpese.ui',K_TPL='notaSpese.tpl';
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const num=v=>{if(v==null||v==='')return 0;let s=String(v).trim().replace(/\s|€/g,'');if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');const n=parseFloat(s);return isNaN(n)?0:n};
const eur=n=>'€ '+n.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2});
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const fmtD=s=>s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(2,4):'';
const ls={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};
const files=new Map();

/* ---------- stato ---------- */
let S={v:2,days:[],del:{},odo:{}};
let U=(()=>{try{const u=JSON.parse(ls.get(K_UI));if(u&&u.mese)return u}catch(e){}const d=new Date();return{mese:d.getMonth()+1,anno:d.getFullYear()}})();
const ym=()=>U.anno+'-'+pad(U.mese);
function norm(x){
 if(!x||!Array.isArray(x.days))return{v:2,days:[],del:{},odo:{},conf:{}};
 const o={v:2,days:x.days.map(d=>({id:d.id||uid(),date:d.date||'',nota:d.nota||(d.date?d.date.slice(0,7):''),desc:d.desc||'',km:d.km||'',u:d.u||0,items:(d.items||[]).map(i=>({id:i.id||uid(),type:i.type||'altre',amount:i.amount||'',with:i.with||'',note:i.note||'',company:!!i.company,rapp:!!i.rapp,rappTouched:!!i.rappTouched,file:i.file||'',size:i.size||0,flag:i.flag||''}))})),del:x.del||{},odo:{},conf:{...(x.conf||{})}};
 if(x.odo&&typeof x.odo==='object')for(const[k,v]of Object.entries(x.odo))o.odo[k]=typeof v==='object'?v:{v:String(v),u:0};
 else if(x.odo&&x.anno&&x.mese)o.odo[x.anno+'-'+pad(x.mese)]={v:String(x.odo),u:0};
 return o;
}
/* unione tra dispositivi: vince la giornata modificata per ultima, ma una nota confermata non cambia più
   (una modifica o una cancellazione fatta dopo la conferma, magari da un dispositivo non aggiornato, si scarta) */
function merge(a,b){
 a=norm(a);if(!b)return a;b=norm(b);
 const conf={...a.conf};for(const[k,v]of Object.entries(b.conf))if(!conf[k]||v.at<conf[k].at)conf[k]=v;
 const dopoConf=d=>{const c=conf[d.nota];return!!c&&d.u>c.at};
 const del={...a.del};for(const[k,v]of Object.entries(b.del))del[k]=Math.max(del[k]||0,v);
 const ver=new Map();for(const d of[...a.days,...b.days]){if(!ver.has(d.id))ver.set(d.id,[]);ver.get(d.id).push(d)}
 const days=[];for(const vs of ver.values()){vs.sort((x,y)=>y.u-x.u);const d=vs.find(v=>!dopoConf(v))||vs[vs.length-1];
  const c=conf[d.nota];if(del[d.id]>=d.u&&!(c&&del[d.id]>c.at))continue;days.push(d)}
 const odo={...a.odo};for(const[k,v]of Object.entries(b.odo))if(!odo[k]||v.u>odo[k].u)odo[k]=v;
 const lim=Date.now()-120*864e5;for(const k in del)if(del[k]<lim)delete del[k];
 return{v:2,days,del,odo,conf};
}
function loadLocal(){
 try{const s=JSON.parse(ls.get(K_DATA));if(s&&s.days)return norm(s)}catch(e){}
 try{const o=JSON.parse(ls.get(K_OLD));if(o&&o.days&&!o.sample)return norm(o)}catch(e){}
 return norm(null);
}
function saveLocal(){ls.set(K_DATA,JSON.stringify(S));ls.set(K_UI,JSON.stringify(U))}
const touch=d=>{if(d)d.u=Date.now();changed()};
function changed(){saveLocal();queue()}

/* ---------- interfaccia ---------- */
/* ogni giornata appartiene a una nota (mese della nota spese), che può essere diverso dal mese della data:
   es. spese di fine dicembre nella nota di gennaio */
const notaDi=d=>d.nota||(d.date?d.date.slice(0,7):ym());
function monthDays(){const p=ym();return S.days.filter(d=>notaDi(d)===p).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'))}
const addMesi=(k,n)=>{const y=+k.slice(0,4),m=+k.slice(5,7)-1+n;return(y+Math.floor(m/12))+'-'+pad((m%12+12)%12+1)};
const bloccata=k=>!!S.conf[k||ym()];
const problemi=d=>(d.date?0:1)+d.items.filter(i=>i.flag||!num(i.amount)).length;
const nomeMese=k=>{const m=MESI[+k.slice(5,7)-1];return m[0]+m.slice(1).toLowerCase()+' '+k.slice(0,4)};
function render(){
 const fx=document.activeElement,fid=fx&&fx.id,sel=fx&&fx.selectionStart!=null?[fx.selectionStart,fx.selectionEnd]:null;
 /* anni: dal 2027 (primo anno della nota spese in app) fino all'anno in corso; a dicembre compare già l'anno nuovo */
 const ANNO_INIZIO=2027,ora=new Date(),ultimo=Math.max(ANNO_INIZIO,ora.getFullYear()+(ora.getMonth()===11?1:0));
 if(U.anno<ANNO_INIZIO){U.anno=ANNO_INIZIO;U.mese=1;saveLocal()}
 const anni=new Set([U.anno]);for(let a=ANNO_INIZIO;a<=ultimo;a++)anni.add(a);S.days.forEach(d=>{const a=+notaDi(d).slice(0,4);if(a>=ANNO_INIZIO)anni.add(a)});
 $('anno').innerHTML=[...anni].sort((a,b)=>b-a).map(a=>`<option value="${a}">${a}</option>`).join('');
 $('mese').innerHTML=MESI.map((m,i)=>`<option value="${i+1}">${m[0]+m.slice(1).toLowerCase()}${S.conf[U.anno+'-'+pad(i+1)]?' · confermata':''}</option>`).join('');
 const note=[];for(let k=ANNO_INIZIO+'-01';k<=ultimo+'-12';k=addMesi(k,1))if(k===ym()||!S.conf[k])note.push(k);
 const lock=bloccata();
 $('lock').hidden=!lock;if(lock){const c=S.conf[ym()];$('lockTxt').textContent=`Nota di ${nomeMese(ym()).toLowerCase()} confermata il ${new Date(c.at).toLocaleDateString('it-IT')}: non si modifica più. Le spese dimenticate inseriscile nella nota di un mese successivo.`}
 ['bDay','bPdf','bDir','bClear'].forEach(i=>$(i).disabled=lock);$('drop').hidden=lock;
 $('mese').value=U.mese;$('anno').value=U.anno;$('odo').value=S.odo[ym()]?.v||'';
 const opts=t=>TYPES.map(x=>`<option value="${x.k}"${x.k===t?' selected':''}>${x.l}</option>`).join('');
 const tutte=monthDays(),days=soloCtrl?tutte.filter(d=>problemi(d)):tutte;
 $('filtri').hidden=!tutte.length;$('fCtrl').checked=soloCtrl;
 $('days').innerHTML=days.map(d=>{const ap=aperte.has(d.id),pr=problemi(d),tot=d.items.reduce((s,i)=>s+num(i.amount),0),dt=d.date?new Date(d.date+'T12:00:00'):null;
 return `<article class="day blocco${pr?' warn':''}${ap?' aperta':''}" data-d="${d.id}">
  <button class="riga" data-a="toggle" aria-expanded="${ap}">
   <span class="dd">${dt?`<b>${GG[dt.getDay()]} ${pad(dt.getDate())}</b><small>${MESI[dt.getMonth()].slice(0,3).toLowerCase()} ${dt.getFullYear()}</small>`:'<b>Senza data</b>'}</span>
   <span class="dc"><b>${esc(d.desc)||'<i>Senza cliente o viaggio</i>'}</b><span class="mini">${d.items.map(i=>`<span>${esc((TT[i.type]||TT.altre).s)}${i.with?' con '+esc(i.with):''} ${num(i.amount)?esc(num(i.amount).toLocaleString('it-IT',{minimumFractionDigits:2})):'—'}</span>`).join('')||'<span>Nessuna spesa</span>'}</span></span>
   <span class="dk">${num(d.km)?num(d.km).toLocaleString('it-IT')+' km':''}</span>
   <span class="dt">${eur(tot)}${pr?`<small class="bad">${pr} da controllare</small>`:''}</span>
   <svg class="frc" viewBox="0 0 16 16"><path d="M4 6l4 4 4-4"/></svg>
  </button>
  <div class="corpo"${ap?'':' hidden'}>
  <div class="dh">
   <div><label for="dt-${d.id}">Data</label><input type="date" id="dt-${d.id}" data-f="date" value="${esc(d.date)}"></div>
   <div><label for="nt-${d.id}">Nella nota di</label><select id="nt-${d.id}" data-f="nota">${note.map(k=>`<option value="${k}"${k===ym()?' selected':''}>${nomeMese(k)}</option>`).join('')}</select></div>
   <div><label for="ds-${d.id}">Viaggio / cliente</label><input id="ds-${d.id}" data-f="desc" value="${esc(d.desc)}" placeholder="es. Visita cliente X – Bergamo"></div>
   <div><label for="km-${d.id}">Km</label><input id="km-${d.id}" data-f="km" inputmode="numeric" value="${esc(d.km)}"></div>
   <button class="x" data-a="delDay" aria-label="Elimina giornata">×</button>
  </div>
  ${!d.date?'<p class="tag bad">Indica la data: senza data la giornata non va nel foglio.</p>':d.date.slice(0,7)<ym()?`<p class="tag">Spesa di ${nomeMese(d.date.slice(0,7)).toLowerCase()} inserita in questa nota.</p>`:d.date.slice(0,7)>ym()?`<p class="tag bad">La data è dopo ${nomeMese(ym()).toLowerCase()}: controlla che sia la nota giusta.</p>`:''}
  <div class="its">${d.items.map(it=>{const t=TT[it.type]||TT.altre;return `
   <div class="it" data-i="${it.id}">
    <div><label for="ty-${it.id}">Spesa</label><select id="ty-${it.id}" data-g="type">${opts(it.type)}</select></div>
    <div><label for="am-${it.id}">Importo €</label><input id="am-${it.id}" data-g="amount" inputmode="decimal" value="${esc(it.amount)}"></div>
    <div><label for="wi-${it.id}">Con chi</label><input id="wi-${it.id}" data-g="with" value="${esc(it.with)}" placeholder="${t.meal||t.sr?'es. Tizio, Caio (cliente)':'—'}"></div>
    <div><label for="no-${it.id}">Note / fornitore</label><input id="no-${it.id}" data-g="note" value="${esc(it.note)}"></div>
    <button class="x" data-a="delIt" aria-label="Elimina spesa">×</button>
    <div class="fl">
     ${t.meal?`<label><input type="checkbox" id="rp-${it.id}" data-g="rapp"${it.rapp?' checked':''}> Di rappresentanza</label>`:''}
     <label><input type="checkbox" id="co-${it.id}" data-g="company"${it.company?' checked':''}> Pagato dall'azienda</label>
     ${it.file?`<span class="tag">${files.has(it.id)?`<a href="#" data-a="open">${esc(it.file)}</a>`:esc(it.file)}</span>`:''}
     ${it.flag?`<span class="tag bad">${esc(it.flag)}</span>`:''}
    </div>
   </div>`}).join('')}</div>
  <button class="add ghost" data-a="addIt">+ Spesa in questa giornata</button>
  </div>
 </article>`}).join('')||(soloCtrl?'<p class="small">Niente da controllare in questa nota.</p>':`<div class="vuoto blocco"><b>La nota di ${nomeMese(ym()).toLowerCase()} è vuota</b><p class="small">Carica le ricevute dal riquadro qui sopra, oppure scrivi una spesa in «Aggiungi una spesa».</p></div>`);
 if(lock)$('days').querySelectorAll('input,select,button:not([data-a=toggle])').forEach(x=>x.disabled=true);
 $('veloce').hidden=lock;vRender();calRender(tutte,lock);
 preview();
 if(fid&&$(fid)){const e=$(fid);e.focus();if(sel&&e.setSelectionRange)try{e.setSelectionRange(sel[0],sel[1])}catch(x){}}
}

function build(){
 const p=ym(),rows=[],sr=[],t17={G:0},warn=[];
 const ds=S.days.filter(d=>d.date&&notaDi(d)===p).sort((a,b)=>a.date.localeCompare(b.date));
 const nd=S.days.filter(d=>!d.date&&notaDi(d)===p).length;
 if(nd)warn.push(`${nd} giornat${nd>1?'e':'a'} senza data: esclus${nd>1?'e':'a'} dal foglio.`);
 /* ogni spesa in una nota sola: avviso se la stessa spesa (data, tipo, importo) è anche in un'altra nota */
 const altrove=new Map();for(const d of S.days)if(d.date&&notaDi(d)!==p)for(const it of d.items){const a=num(it.amount);if(a)altrove.set(d.date+'|'+it.type+'|'+a.toFixed(2),notaDi(d))}
 for(const d of ds)for(const it of d.items){const a=num(it.amount),k=d.date+'|'+it.type+'|'+a.toFixed(2);if(a&&altrove.has(k))warn.push(`Possibile doppione: ${fmtD(d.date)} ${(TT[it.type]||TT.altre).l.toLowerCase()} ${eur(a)} è anche nella nota di ${nomeMese(altrove.get(k)).toLowerCase()}.`)}
 for(const d of ds){
  const r={date:d.date,desc:d.desc||'',km:num(d.km),v:Object.fromEntries(COLS.map(c=>[c,0])),O:0},extra=[];let pg2=false;
  for(const it of d.items){
   const a=num(it.amount),t=TT[it.type]||TT.altre;
   if(!a)warn.push(`${fmtD(d.date)}: una spesa senza importo.`);
   if(t.t17){t17.G+=a;continue}
   const rapp=t.meal&&it.rapp;
   if(it.company)r.O+=a;else r.v[rapp?'M':t.c]+=a;
   if(t.meal&&it.with)extra.push(`${t.l.toLowerCase()}${rapp?' di rappr.':''} con ${it.with}`);
   if((rapp||t.sr)&&!it.company){pg2=true;sr.push({date:d.date,spesa:rapp?t.l:(it.note||t.l),descr:[rapp?t.l+' con '+(it.with||'…'):(it.with?'con '+it.with:''),d.desc,rapp&&it.note?it.note:''].filter(Boolean).join(' – '),tipo:rapp?'R':t.sr,imp:a})}
  }
  if(extra.length)r.desc=[r.desc,...extra].filter(Boolean).join(' · ');
  if(pg2)r.desc+=' (v. pag. 2)';
  rows.push(r);
 }
 if(rows.length>15)warn.push(`Ci sono ${rows.length} giornate: il modello ne ha 15. Unisci qualche giornata.`);
 if(sr.length>17)warn.push(`La pagina 2 ha 17 righe: ne servirebbero ${sr.length}.`);
 const tot=rows.reduce((s,r)=>s+COLS.reduce((x,c)=>x+r.v[c],0),0)+t17.G;
 return{rows,sr,t17,warn,tot,km:rows.reduce((s,r)=>s+r.km,0)};
}

function preview(){
 const b=build(),n=v=>v?v.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2}):'';
 const md=monthDays(),nRic=md.reduce((n,d)=>n+d.items.length,0),nCtrl=md.reduce((n,d)=>n+problemi(d),0),dl=(U.dl||{})[ym()],cf=S.conf[ym()];
 const passi=[
  {t:'Carica le ricevute',s:nRic?`${nRic} spese inserite`:'PDF, foto o a mano',ok:nRic>0,a:'carica'},
  {t:'Controlla',s:nRic?(nCtrl?`${nCtrl} da controllare`:'Tutto a posto'):'—',ok:nRic>0&&!nCtrl,a:'controlla',bad:nCtrl>0},
  {t:'Scarica l\'Excel',s:dl?'Scaricato il '+new Date(dl).toLocaleDateString('it-IT'):'Modello BASE_NOTA_SPESE',ok:!!dl,a:'excel'},
  {t:'Conferma',s:cf?'Confermata':'Blocca la nota',ok:!!cf,a:'excel'}];
 const cur=passi.findIndex(p=>!p.ok);
 $('passi').innerHTML=passi.map((p,i)=>`<button class="passo${p.ok?' fatto':''}${i===cur?' ora':''}${p.bad?' bad':''}" data-p="${p.a}"><span class="num">${p.ok?'<svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>':i+1}</span><span><b>${p.t}</b><small>${esc(p.s)}</small></span></button>`).join('');
 const tipi=[['F','Pedaggi'],['G','Treno / aereo'],['H','Taxi'],['I','Colazioni'],['J','Pranzi'],['K','Cene'],['L','Albergo'],['M','Rappresentanza'],['N','Altre spese']].map(([c,l])=>({l,v:b.rows.reduce((s,r)=>s+r.v[c],0)+(c==='G'?b.t17.G:0)}));
 const az=b.rows.reduce((s,r)=>s+r.O,0);if(az)tipi.push({l:'Pagate dall\'azienda',v:az,az:1});
 const vt=tipi.filter(t=>t.v),mx=Math.max(1,...vt.map(t=>t.v));
 $('perTipo').hidden=!vt.length;$('perTipoL').innerHTML=vt.sort((a,b)=>b.v-a.v).map(t=>`<div class="bar${t.az?' az':''}"><span>${t.l}</span><i><em style="width:${(t.v/mx*100).toFixed(1)}%"></em></i><b>${eur(t.v)}</b></div>`).join('');
 $('kTot').textContent=eur(b.tot);$('kKm').textContent=b.km.toLocaleString('it-IT');$('kDays').textContent=b.rows.length;
 $('pvT').textContent='Anteprima foglio '+MESI[U.mese-1];
 const H=['Data','Descrizione','Km','Pedaggi','Treno/aereo','Taxi','Colaz.','Pranzo','Cena','Albergo','Rappr.','Altre','Azienda','Dipendente'];
 const tr=b.rows.map(r=>{const p=COLS.reduce((x,c)=>x+r.v[c],0);return `<tr><td>${fmtD(r.date)}</td><td>${esc(r.desc)}</td><td>${r.km||''}</td>${COLS.map(c=>`<td>${n(r.v[c])}</td>`).join('')}<td>${n(r.O)}</td><td>${n(p)}</td></tr>`}).join('');
 const tp=b.t17.G?`<tr><td></td><td>TELEPASS</td><td></td><td></td><td>${n(b.t17.G)}</td>${'<td></td>'.repeat(7)}<td>${n(b.t17.G)}</td><td>${n(b.t17.G)}</td></tr>`:'';
 $('pv').innerHTML=`<thead><tr>${H.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${tr}${tp}</tbody><tfoot><tr><td></td><td>Totale da riscuotere</td><td>${b.km||''}</td><td colspan="10"></td><td>${n(b.tot)}</td></tr></tfoot>`;
 $('sr').innerHTML=b.sr.length?`<thead><tr><th>Data</th><th>Descrizione e motivazione</th><th>Spesa</th><th>Tipo</th><th>Importo</th></tr></thead><tbody>${b.sr.map(s=>`<tr><td>${fmtD(s.date)}</td><td>${esc(s.descr)}</td><td>${esc(s.spesa)}</td><td>${s.tipo}</td><td>${n(s.imp)}</td></tr>`).join('')}</tbody>`:'<tbody><tr><td class="small">Nessuna spesa di rappresentanza o altra spesa.</td></tr></tbody>';
 $('warn').innerHTML=b.warn.map(w=>`<div>${esc(w)}</div>`).join('');
 confRender();
}

/* ---------- eventi giornate ---------- */
const findDay=el=>S.days.find(d=>d.id===el.closest('[data-d]')?.dataset.d);
const findIt=(d,el)=>d?.items.find(i=>i.id===el.closest('[data-i]')?.dataset.i);
$('days').addEventListener('input',e=>{
 const el=e.target,d=findDay(el);if(!d||bloccata())return;
 if(el.dataset.f){d[el.dataset.f]=el.value;touch(d);if(el.dataset.f==='nota'){log(`Giornata ${fmtD(d.date)} spostata nella nota di ${nomeMese(el.value).toLowerCase()}.`);render()}else if(el.dataset.f==='date')render();else preview();return}
 const it=findIt(d,el);if(!it||!el.dataset.g)return;
 const k=el.dataset.g;it[k]=el.type==='checkbox'?el.checked:el.value;
 if(k==='with'&&el.value&&!it.rappTouched&&TT[it.type]?.meal){it.rapp=true;const c=$('rp-'+it.id);if(c)c.checked=true}
 if(k==='rapp')it.rappTouched=true;
 if(k==='amount')it.flag='';
 touch(d);
 if(k==='type')render();else preview();
});
$('days').addEventListener('click',e=>{
 const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;
 const d=findDay(e.target);if(!d)return;
 if(a==='toggle'){aperte.has(d.id)?aperte.delete(d.id):aperte.add(d.id);render();return}
 if(a!=='open'&&bloccata())return;
 if(a==='open'){e.preventDefault();const f=files.get(findIt(d,e.target)?.id);if(f){const u=URL.createObjectURL(f);if(!window.open(u,'_blank'))location.href=u}return}
 if(a==='delDay'){const u=undoPrep();S.days=S.days.filter(x=>x!==d);S.del[d.id]=Date.now();changed();toast(`Giornata ${fmtD(d.date)||'senza data'} eliminata.`,u)}
 if(a==='addIt'){d.items.push({id:uid(),type:'pranzo',amount:'',with:'',note:'',company:false,rapp:false,file:''});touch(d)}
 if(a==='delIt'){const u=undoPrep(),it=findIt(d,e.target);d.items=d.items.filter(x=>x!==it);touch(d);toast(`Spesa ${(TT[it.type]||TT.altre).s.toLowerCase()} eliminata.`,u)}
 render();
});
$('bDay').onclick=()=>{if(bloccata())return;const t=today();const nd={id:uid(),date:t.startsWith(ym())?t:ym()+'-01',nota:ym(),desc:'',km:'',items:[],u:Date.now()};S.days.push(nd);aperte.add(nd.id);changed();render();$('ds-'+nd.id)?.focus()};
let clr=0;const clrHTML=$('bClear').innerHTML;
$('bClear').onclick=()=>{if(bloccata())return;const b=$('bClear');if(!clr){clr=1;b.textContent='Conferma: svuota il mese';setTimeout(()=>{clr=0;b.innerHTML=clrHTML},4000);return}
 clr=0;b.innerHTML=clrHTML;const u=undoPrep();setTimeout(()=>toast('Nota svuotata.',u));const now=Date.now();for(const d of monthDays())S.del[d.id]=now;const gone=new Set(monthDays());S.days=S.days.filter(d=>!gone.has(d));changed();render()};
$('mese').onchange=e=>{U.mese=+e.target.value;saveLocal();render()};
$('anno').onchange=e=>{U.anno=+e.target.value||new Date().getFullYear();saveLocal();render()};
$('odo').oninput=e=>{S.odo[ym()]={v:e.target.value,u:Date.now()};changed()};
$('base').onchange=e=>{$('mineBox').hidden=e.target.value!=='mine'};

/* ---------- lettura PDF ---------- */
if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.js',location.href).href;
const MN={gen:1,feb:2,mar:3,apr:4,mag:5,giu:6,lug:7,ago:8,set:9,ott:10,nov:11,dic:12};
async function pdfText(f){
 const pdf=await pdfjsLib.getDocument({data:await f.arrayBuffer()}).promise;const lines=[];
 for(let p=1;p<=Math.min(pdf.numPages,4);p++){
  const c=await(await pdf.getPage(p)).getTextContent(),g=new Map();
  for(const it of c.items){if(!it.str.trim())continue;const y=Math.round(it.transform[5]/3);if(!g.has(y))g.set(y,[]);g.get(y).push(it)}
  [...g.keys()].sort((a,b)=>b-a).forEach(y=>lines.push(g.get(y).sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str).join(' ').replace(/\s+/g,' ').trim()));
 }
 return lines;
}
const AMT=/(?<![\d.,])(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2})(?![\d])/g;
function guess(lines,name){
 const all=lines.join('\n'),lo=(all+' '+name).toLowerCase();
 let date='';
 for(const m of all.matchAll(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})\b/g)){let[,d,mo,y]=m;y=+y<100?2000+ +y:+y;if(+mo>=1&&+mo<=12&&+d>=1&&+d<=31&&y>2015&&y<2040){date=y+'-'+pad(mo)+'-'+pad(d);break}}
 if(!date)for(const m of all.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)){if(+m[2]<=12){date=m[0];break}}
 if(!date){const m=all.toLowerCase().match(/\b(\d{1,2})\s+(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\.?\s+(\d{4})/);if(m)date=m[3]+'-'+pad(MN[m[2]])+'-'+pad(m[1])}
 let best=null;
 lines.forEach((l,i)=>{const L=l.toLowerCase();let sc=0;
  if(/totale (complessivo|documento|da pagare|euro|eur\b|fattura|pagato)|importo pagato|pagamento elettronico|totale ricevuta|tot\. ?doc/.test(L))sc=3;
  else if(/\btotale\b|\btot\b|importo\b|pagato|da pagare/.test(L))sc=2;
  if(!sc||/imponibile|subtotale|sconto|resto|\biva\b|non riscosso/.test(L))return;
  let am=[...l.matchAll(AMT)].map(m=>num(m[1]));if(!am.length&&lines[i+1])am=[...lines[i+1].matchAll(AMT)].map(m=>num(m[1]));
  for(const a of am)if(a>0&&a<20000&&(!best||sc>best.sc||(sc===best.sc&&a>best.a)))best={a,sc}});
 if(!best){const am=[...all.matchAll(AMT)].map(m=>num(m[1])).filter(a=>a>0&&a<20000);if(am.length)best={a:Math.max(...am),sc:0}}
 const tm=all.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?::\d\d)?\b(?![\/.\-]\d)/);const hr=tm?+tm[1]:12;
 const a=best?.a||0;let type='altre';
 if(/telepass/.test(lo))type='telepass';
 else if(/autostrad|pedagg|casello|parchegg|parking|\bsosta\b|easypark|apcoa|saba\b/.test(lo))type='pedaggio';
 else if(/trenitalia|\bitalo\b|frecciarossa|biglietto ferroviario|ryanair|easyjet|ita airways|lufthansa|carta d.imbarco|boarding pass|\bvolo\b/.test(lo))type='treno';
 else if(/\btaxi\b|\buber\b|free ?now|radiotaxi|metropolitana|\batm\b|\batac\b/.test(lo))type='taxi';
 else if(/hotel|albergo|\bb&b\b|booking\.com|pernottament|\bibis\b|resort|tassa di soggiorno/.test(lo))type='albergo';
 else if(/ristorante|trattoria|osteria|pizzeria|coperto|bistrot|sushi|braceria|agriturismo|autogrill|tavola calda|menu/.test(lo))type=hr>=17?'cena':(hr<11&&a<12?'colazione':'pranzo');
 else if(/\bbar\b|caff[eè]|cappuccino|cornetto|brioche|pasticceria/.test(lo))type=a<12?'colazione':(hr>=17?'cena':'pranzo');
 const vendor=(lines.find(l=>/[a-zA-Z]{3}/.test(l)&&!/documento commerciale|fattura|ricevuta|scontrino|pagina|copia|cortesia/i.test(l))||'').slice(0,60);
 return{date,amount:a?a.toFixed(2).replace('.',','):'',type,vendor,txt:all.length};
}
async function addFiles(list){
 if(bloccata()){log('Questa nota è confermata: scegli in alto il mese della nota in cui inserire le spese.');return}
 const isImg=f=>/^image\//.test(f.type)||/\.(jpe?g|png|heic|heif|webp)$/i.test(f.name);
 const pdfs=[...list].filter(f=>/\.pdf$/i.test(f.name)||f.type==='application/pdf'||isImg(f));
 if(!pdfs.length){log('Nessun PDF o foto trovato.');return}
 if(!window.pdfjsLib&&pdfs.some(f=>!isImg(f))){log('Lettore PDF non caricato: ricarica la pagina.');return}
 const seen=new Set(S.days.flatMap(d=>d.items.map(i=>i.file+'|'+(i.size||''))));
 let ok=0,dub=0,skip=0;const nd=[];
 log(`Leggo ${pdfs.length} PDF…`);
 for(const f of pdfs){
  if(seen.has(f.name+'|'+f.size)){skip++;continue}
  let g;
  if(isImg(f)){const t=f.lastModified?new Date(f.lastModified):null;g={date:t?t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate()):'',amount:'',type:'altre',vendor:'',txt:0,img:true}}
  else try{g=guess(await pdfText(f),f.name)}catch(e){g={date:'',amount:'',type:'altre',vendor:'',txt:0}}
  const it={id:uid(),type:g.type,amount:g.amount,with:'',note:g.vendor,company:false,rapp:false,file:f.name,size:f.size,flag:''};
  if(g.img)it.flag='Foto: controlla la data (è quella della foto) e inserisci tipo e importo';
  else if(g.txt<20)it.flag='PDF senza testo (scansione): inserisci importo e data a mano';
  else if(!g.amount||!g.date)it.flag='Controlla '+[!g.date&&'data',!g.amount&&'importo'].filter(Boolean).join(' e ');
  if(it.flag)dub++;else ok++;
  files.set(it.id,f);
  let d=S.days.find(x=>g.date&&x.date===g.date&&notaDi(x)===ym());
  if(!d){d={id:uid(),date:g.date,nota:ym(),desc:'',km:'',items:[],u:0};S.days.push(d)}
  d.items.push(it);d.u=Date.now();if(it.flag||!d.date)aperte.add(d.id);
  if(g.date)nd.push(g.date);
 }
 const prima=nd.filter(x=>x.slice(0,7)<ym()).length;
 log(`Lette ${ok+dub} ricevute nella nota di ${nomeMese(ym()).toLowerCase()}: ${ok} completi, ${dub} da controllare${prima?`, ${prima} con data dei mesi precedenti`:''}${skip?`, ${skip} già presenti`:''}.`);
 changed();render();
}
function log(t){$('log').textContent=t}
const dz=$('drop');
['dragenter','dragover'].forEach(x=>dz.addEventListener(x,e=>{e.preventDefault();dz.classList.add('on')}));
['dragleave','drop'].forEach(x=>dz.addEventListener(x,e=>{e.preventDefault();dz.classList.remove('on')}));
dz.addEventListener('drop',async e=>{
 const out=[],ents=[...(e.dataTransfer.items||[])].map(i=>i.webkitGetAsEntry?.()).filter(Boolean);
 if(ents.length){
  const walk=en=>new Promise(res=>{if(en.isFile)en.file(f=>{out.push(f);res()},res);else{const r=en.createReader(),acc=[];const rd=()=>r.readEntries(async es=>{if(!es.length){for(const x of acc)await walk(x);res()}else{acc.push(...es);rd()}},res);rd()}});
  for(const en of ents)await walk(en);
 }else out.push(...e.dataTransfer.files);
 addFiles(out);
});
$('bPdf').onclick=()=>$('fPdf').click();
dz.addEventListener('click',()=>{if(!bloccata())$('fPdf').click()});dz.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&!bloccata()){e.preventDefault();$('fPdf').click()}});$('bDir').onclick=()=>$('fDir').click();
$('fPdf').onchange=e=>{addFiles(e.target.files);e.target.value=''};
$('fDir').onchange=e=>{addFiles(e.target.files);e.target.value=''};

/* ---------- scrittura Excel ---------- */
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const colN=c=>c.split('').reduce((s,x)=>s*26+x.charCodeAt(0)-64,0);
const serial=s=>(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))-Date.UTC(1899,11,30))/864e5;
function cellEl(doc,ref){
 const rn=+ref.match(/\d+/)[0],sd=doc.getElementsByTagNameNS(NS,'sheetData')[0];
 let row=[...sd.getElementsByTagNameNS(NS,'row')].find(r=>+r.getAttribute('r')===rn);
 if(!row){row=doc.createElementNS(NS,'row');row.setAttribute('r',rn);const nx=[...sd.children].find(r=>+r.getAttribute('r')>rn);sd.insertBefore(row,nx||null)}
 let c=[...row.children].find(x=>x.getAttribute('r')===ref);
 if(!c){c=doc.createElementNS(NS,'c');c.setAttribute('r',ref);const cn=colN(ref.match(/[A-Z]+/)[0]);const nx=[...row.children].find(x=>colN(x.getAttribute('r').match(/[A-Z]+/)[0])>cn);row.insertBefore(c,nx||null)}
 return c;
}
function setC(doc,ref,v){
 const c=cellEl(doc,ref);while(c.firstChild)c.removeChild(c.firstChild);c.removeAttribute('t');
 if(v===null||v===undefined||v==='')return;
 if(typeof v==='number'){const e=doc.createElementNS(NS,'v');e.textContent=String(Math.round(v*100)/100);c.appendChild(e)}
 else{c.setAttribute('t','inlineStr');const is=doc.createElementNS(NS,'is'),t=doc.createElementNS(NS,'t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=v;is.appendChild(t);c.appendChild(is)}
}
async function sheetPaths(zip){
 const P=new DOMParser(),wb=P.parseFromString(await zip.file('xl/workbook.xml').async('string'),'application/xml');
 const rels=P.parseFromString(await zip.file('xl/_rels/workbook.xml.rels').async('string'),'application/xml');
 const rm={};for(const r of rels.getElementsByTagName('Relationship'))rm[r.getAttribute('Id')]=r.getAttribute('Target');
 const sh=[...wb.getElementsByTagNameNS(NS,'sheet')].map(s=>{const t=rm[s.getAttribute('r:id')||s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')];return{name:s.getAttribute('name'),el:s,path:t.startsWith('/')?t.slice(1):'xl/'+t}});
 return{wb,sh};
}
async function makeXlsx(){
 const b=build();
 if(!b.rows.length&&!b.t17.G)throw new Error('Nessuna giornata nel mese scelto.');
 if(b.rows.length>15)throw new Error('Troppe giornate per il modello (massimo 15).');
 let buf;
 if($('base').value==='mine'){const f=$('fMine').files[0];if(!f)throw new Error('Scegli il tuo file annuale .xlsx.');buf=await f.arrayBuffer()}
 else buf=Uint8Array.from(atob(await template()),c=>c.charCodeAt(0));
 const zip=await JSZip.loadAsync(buf),ser=new XMLSerializer(),P=new DOMParser();
 const{wb,sh}=await sheetPaths(zip);
 const mn=MESI[U.mese-1],ms=sh.find(s=>s.name.trim().toUpperCase()===mn);
 if(!ms)throw new Error('Nel file non c\'è il foglio '+mn+'.');
 const doc=P.parseFromString(await zip.file(ms.path).async('string'),'application/xml');
 for(let r=2;r<=17;r++){for(const c of['C','E',...COLS])setC(doc,c+r,null);if(r<17){setC(doc,'D'+r,null);setC(doc,'O'+r,0)}}
 b.rows.forEach((x,i)=>{const r=i+2;setC(doc,'C'+r,serial(x.date));setC(doc,'D'+r,x.desc);if(x.km)setC(doc,'E'+r,x.km);COLS.forEach(c=>x.v[c]&&setC(doc,c+r,x.v[c]));setC(doc,'O'+r,x.O)});
 if(b.t17.G)setC(doc,'G17',b.t17.G);
 zip.file(ms.path,ser.serializeToString(doc));
 const ss=sh.find(s=>/^SR/i.test(s.name));
 if(ss){const d2=P.parseFromString(await zip.file(ss.path).async('string'),'application/xml');
  for(let r=2;r<=18;r++)for(const c of'ABCDE')setC(d2,c+r,null);
  b.sr.slice(0,17).forEach((s,i)=>{const r=i+2;setC(d2,'A'+r,serial(s.date));setC(d2,'B'+r,s.spesa);setC(d2,'C'+r,s.descr);setC(d2,'D'+r,s.tipo);setC(d2,'E'+r,s.imp)});
  zip.file(ss.path,ser.serializeToString(d2));
  if(b.sr.length)ss.el.removeAttribute('state')}
 const ks=sh.find(s=>s.name.trim().toLowerCase()==='km'),odo=num(S.odo[ym()]?.v);
 if(ks&&odo){const d3=P.parseFromString(await zip.file(ks.path).async('string'),'application/xml');setC(d3,'C'+(U.mese+1),odo);zip.file(ks.path,ser.serializeToString(d3))}
 const wv=wb.getElementsByTagNameNS(NS,'workbookView')[0];if(wv){wv.setAttribute('activeTab',sh.indexOf(ms));wv.removeAttribute('firstSheet')}
 const cp=wb.getElementsByTagNameNS(NS,'calcPr')[0];if(cp)cp.setAttribute('fullCalcOnLoad','1');
 zip.file('xl/workbook.xml',ser.serializeToString(wb));
 for(const s of sh){const f=zip.file(s.path);if(!f)continue;let x=await f.async('string');x=x.replace(/<sheetView\b([^>]*?)\s+tabSelected="1"/,'<sheetView$1');if(s===ms)x=x.replace(/<sheetView\b/,'<sheetView tabSelected="1"');zip.file(s.path,x)}
 let ct=await zip.file('[Content_Types].xml').async('string');
 zip.file('[Content_Types].xml',ct.replace('spreadsheetml.template.main+xml','spreadsheetml.sheet.main+xml'));
 const out=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 return{blob:out,name:`Nota spese ${U.anno}-${pad(U.mese)} ${mn}.xlsx`};
}
/* ---------- database di OBO Hub (solo amministratore) ---------- */
const okDb=r=>{if(r.error)throw new Error(r.error.message||String(r.error));return r.data};
async function impronta(t){const h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));return Array.from(h,x=>x.toString(16).padStart(2,'0')).join('')}
async function ultima(tipo,col){const d=okDb(await sb.from('app_ns_versione').select(col).eq('tipo',tipo).order('creato_at',{ascending:false}).limit(1));return d&&d[0]||null}

/* modello: copia sul dispositivo, altrimenti dal database */
async function template(){
 const c=ls.get(K_TPL);if(c)return c;
 const v=await ultima('modello','contenuto');
 if(!v)throw new Error('Manca il modello: caricalo da Salvataggio e modello, oppure scegli “Il mio file”.');
 ls.set(K_TPL,v.contenuto);tplLabel();return v.contenuto;
}
function tplLabel(){$('tplSt').textContent=ls.get(K_TPL)?'Modello presente su questo dispositivo.':'Su questo dispositivo il modello si scarica dal database al primo export.'}
const b64=buf=>{let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
$('bTpl').onclick=()=>$('fTpl').click();
$('fTpl').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const z=await JSZip.loadAsync(await f.arrayBuffer());const{sh}=await sheetPaths(z);if(!sh.some(s=>s.name.trim().toUpperCase()==='GENNAIO'))throw new Error('Il file non sembra il modello della nota spese (manca il foglio GENNAIO).');
  const data=b64(await f.arrayBuffer());setMsg('Salvo il modello…');
  okDb(await sb.from('app_ns_versione').insert({tipo:'modello',contenuto:data,impronta:await impronta(data),nome:f.name.slice(0,120)}));
  ls.set(K_TPL,data);tplLabel();setMsg('Modello salvato nel database di OBO Hub e su questo dispositivo.','ok')}
 catch(err){setMsg(err.message||'Modello non valido.','bad')}};

async function download(blob,name){
 if(window.claude?.use){const dl=await window.claude.use('downloads');if(!dl)throw new Error('Da qui non posso scaricare file.');
  try{await dl.save({filename:name,data:blob})}catch(e){throw new Error(e?.code==='declined'?'Download annullato.':'Download non riuscito.')}return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
function msg(t,c){$('msg').textContent=t;$('msg').className=c||''}
/* ---------- conferma della nota: dopo non si modifica più ---------- */
function confRender(){const c=S.conf[ym()],n=nomeMese(ym()).toLowerCase();
 $('confBox').hidden=!!c;$('confOk').hidden=!c;$('bConf').textContent='Conferma la nota di '+n;
 if(c)$('confOk').textContent=`Confermata il ${new Date(c.at).toLocaleDateString('it-IT')} alle ${new Date(c.at).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}: ${eur(c.tot)}, ${c.km.toLocaleString('it-IT')} km, ${c.n} giornate. Non si modifica più; puoi solo scaricarla di nuovo.`}
let cfm=0;
$('bConf').onclick=()=>{if(bloccata())return;const b=build();
 if(!b.rows.length&&!b.t17.G){msg('Nella nota non ci sono giornate da confermare.','bad');return}
 if(!cfm){cfm=1;$('bConf').textContent='Sì, conferma: dopo non si potrà più modificare';setTimeout(()=>{cfm=0;confRender()},5000);return}
 cfm=0;S.conf[ym()]={at:Date.now(),tot:Math.round(b.tot*100)/100,km:b.km,n:b.rows.length};changed();render();msg('Nota confermata.','ok')};
$('bXls').onclick=async()=>{try{msg('Preparo il file…');const{blob,name}=await makeXlsx();await download(blob,name);U.dl={...(U.dl||{}),[ym()]:Date.now()};saveLocal();preview();msg('Scaricato: '+name,'ok')}catch(e){msg(e.message||String(e),'bad')}};

/* ---------- backup su file ---------- */
$('bExp').onclick=async()=>{try{await download(new Blob([JSON.stringify(S,null,1)],{type:'application/json'}),`Nota spese backup ${today()}.json`);setMsg('Backup scaricato.','ok')}catch(e){setMsg(e.message,'bad')}};
$('bImp').onclick=()=>$('fImp').click();
$('fImp').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const x=JSON.parse(await f.text());if(!x||!Array.isArray(x.days))throw 0;const n=x.days.length;S=merge(S,x);changed();render();setMsg(`Backup importato: ${n} giornate unite ai dati presenti.`,'ok')}catch(err){setMsg('Il file non è un backup della nota spese.','bad')}};
function setMsg(t,c){$('setMsg').textContent=t;$('setMsg').style.color=c==='bad'?'var(--rosso)':c==='ok'?'var(--ok)':''}

/* ---------- salvataggio nel database (unione per giornata, poi nuova versione se è cambiato qualcosa) ---------- */
let tmr=null,busy=false,again=false,lastOk=0;
function st(t){const p=$('sync');p.innerHTML='';const a=document.createElement('a');a.href='#salvataggio';a.textContent=t;p.appendChild(a)}
function queue(){clearTimeout(tmr);st('Salvataggio…');tmr=setTimeout(sync,4000)}
async function sync(){
 if(busy){again=true;return}busy=true;
 try{
  const v=await ultima('dati','contenuto,impronta');
  let remoto=null;if(v){try{remoto=JSON.parse(v.contenuto)}catch(e){}}
  const m=merge(S,remoto);
  if(JSON.stringify(m)!==JSON.stringify(S)){S=m;saveLocal();render()}
  const testo=JSON.stringify(S),imp=await impronta(testo);
  const vuoto=!S.days.length&&!Object.keys(S.del).length&&!Object.keys(S.odo).length;
  if(!(v?v.impronta===imp:vuoto))okDb(await sb.from('app_ns_versione').insert({tipo:'dati',contenuto:testo,impronta:imp}));
  lastOk=Date.now();const d=new Date();st('Salvato in OBO Hub alle '+pad(d.getHours())+':'+pad(d.getMinutes()));
 }catch(e){st('Non salvato online ('+(e.message||'offline')+'): riprovo');clearTimeout(tmr);tmr=setTimeout(sync,30000)}
 finally{busy=false;if(again){again=false;sync()}}
}
$('bSync').onclick=async()=>{setMsg('Sincronizzo…');await sync();setMsg(`Sincronizzato: ${S.days.length} giornate salvate in OBO Hub.`,'ok')};
addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&tmr){clearTimeout(tmr);sync()}else if(document.visibilityState==='visible'&&Date.now()-lastOk>20000)sync()});

/* ---------- calendario del mese della nota: tocca un giorno per aprirlo o crearlo ---------- */
function calRender(tutte,lock){
 const p=ym(),y=+p.slice(0,4),m=+p.slice(5,7),n=new Date(y,m,0).getDate(),primo=(new Date(y,m-1,1).getDay()+6)%7,oggi=today();
 const per={};for(const d of tutte)if(d.date&&d.date.startsWith(p)){const g=+d.date.slice(8,10);(per[g]=per[g]||[]).push(d)}
 let h=['lun','mar','mer','gio','ven','sab','dom'].map(x=>`<span class="cw">${x}</span>`).join('')+'<span></span>'.repeat(primo);
 for(let g=1;g<=n;g++){const ds=per[g]||[],tot=ds.reduce((s,d)=>s+d.items.reduce((a,i)=>a+num(i.amount),0),0),pr=ds.some(problemi),key=p+'-'+pad(g),fe=(primo+g-1)%7>4;
  h+=`<button class="cg${ds.length?' pieno':''}${pr?' bad':''}${key===oggi?' oggi':''}${fe?' fe':''}" data-g="${key}"${lock&&!ds.length?' disabled':''} title="${ds.length?eur(tot):'Aggiungi una spesa'}"><b>${g}</b>${ds.length?`<small>${tot?Math.round(tot).toLocaleString('it-IT')+' €':'·'}</small>`:''}</button>`}
 $('calG').innerHTML=h;
 const prima=tutte.filter(d=>d.date&&d.date<p+'-01');
 $('calNota').textContent=prima.length?`In più: ${prima.length} giornat${prima.length>1?'e':'a'} di mesi precedenti, nell'elenco qui sotto con la loro data.`:'Tocca un giorno per aggiungere o vedere le spese.';
 $('calT').textContent='Calendario di '+nomeMese(p).toLowerCase();
}
$('calG').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;const key=b.dataset.g;
 const d=monthDays().find(x=>x.date===key);
 if(d){aperte.add(d.id);soloCtrl=false;render();document.querySelector(`[data-d="${d.id}"]`)?.scrollIntoView({block:'center'});return}
 if(bloccata())return;$('vData').value=key;$('veloce').scrollIntoView({block:'center'});$('vImp').focus();vMsg(`Data impostata al ${fmtD(key)}: scegli il tipo e scrivi l'importo.`,'ok')});

/* ---------- aggiunta veloce, filtro, annulla ---------- */
let vTipo='pranzo';
function vRender(){
 $('vTipi').innerHTML=TYPES.map(t=>`<button type="button" class="tipo${t.k===vTipo?' on':''}" data-t="${t.k}" aria-pressed="${t.k===vTipo}">${t.s}</button>`).join('');
 const t=TT[vTipo];$('vConBox').hidden=!(t.meal||t.sr);
 const dv=$('vData');if(!dv.value||notaDi({date:dv.value,nota:''})>ym()){const o=today();dv.value=o.startsWith(ym())?o:(monthDays().filter(d=>d.date).pop()?.date||ym()+'-01')}
}
$('vTipi').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;vTipo=b.dataset.t;vRender();$('vImp').focus()});
function vAggiungi(){
 if(bloccata())return;
 const data=$('vData').value,imp=num($('vImp').value);
 if(!data){vMsg('Scegli la data.','bad');$('vData').focus();return}
 if(!imp){vMsg('Scrivi l\'importo.','bad');$('vImp').focus();return}
 const t=TT[vTipo],con=t.meal||t.sr?$('vCon').value.trim():'';
 let d=S.days.find(x=>x.date===data&&notaDi(x)===ym());
 if(!d){d={id:uid(),date:data,nota:ym(),desc:'',km:'',items:[],u:0};S.days.push(d)}
 d.items.push({id:uid(),type:vTipo,amount:imp.toFixed(2).replace('.',','),with:con,note:$('vNote').value.trim(),company:false,rapp:!!(t.meal&&con),rappTouched:false,file:'',flag:''});
 touch(d);
 vMsg(`Aggiunto: ${t.s.toLowerCase()}${con?' con '+con:''} ${eur(imp)} il ${fmtD(data)}${t.meal&&con?' (di rappresentanza)':''}.`,'ok');
 $('vImp').value='';$('vCon').value='';$('vNote').value='';render();$('vImp').focus();
}
function vMsg(t,c){$('vMsg').textContent=t;$('vMsg').style.color=c==='bad'?'var(--rosso)':'var(--ok)'}
$('vAdd').onclick=vAggiungi;
['vImp','vCon','vNote','vData'].forEach(i=>$(i).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();vAggiungi()}}));
$('fCtrl').onchange=e=>{soloCtrl=e.target.checked;render()};
$('bApri').onclick=()=>{monthDays().forEach(d=>aperte.add(d.id));render()};
$('bChiudi').onclick=()=>{aperte.clear();render()};
/* annulla: torna a com'era prima dell'eliminazione (le giornate tornano come modificate adesso, così vincono anche sugli altri dispositivi) */
function undoPrep(){const snap=JSON.stringify(S);return()=>{const prima=norm(JSON.parse(snap)),ora=Date.now(),ids=new Set(S.days.map(d=>d.id));
 for(const d of prima.days)if(!ids.has(d.id)||JSON.stringify(d)!==JSON.stringify(S.days.find(x=>x.id===d.id)))d.u=ora;
 for(const k in prima.del)if(!(k in S.del))prima.del[k]=S.del[k];
 prima.conf={...S.conf,...prima.conf};S=prima;changed();render();toast('Ripristinato.')}}
let tT=null;
function toast(t,undo){const el=$('toast');$('toastTxt').textContent=t;$('toastBtn').hidden=!undo;$('toastBtn').onclick=()=>{el.hidden=true;undo&&undo()};el.hidden=false;clearTimeout(tT);tT=setTimeout(()=>el.hidden=true,undo?9000:3000)}

$('passi').addEventListener('click',e=>{const p=e.target.closest('[data-p]')?.dataset.p;if(!p)return;
 if(p==='carica'){if(!bloccata())$('fPdf').click()}
 else if(p==='controlla'){soloCtrl=true;monthDays().filter(problemi).forEach(d=>aperte.add(d.id));render();$('days').scrollIntoView({block:'start'})}
 else location.hash='#excel'});

/* ---------- pagine (le voci del menu comune sono in comune/barra-crm.js) ---------- */
const PAGINE=['giornate','excel','salvataggio'];
function pagina(){const h=location.hash.slice(1);const p=PAGINE.includes(h)?h:'giornate';
 document.querySelectorAll('[data-pagina]').forEach(x=>x.hidden=x.dataset.pagina!==p);scrollTo(0,0)}
addEventListener('hashchange',pagina);
pagina();

/* ---------- avvio ---------- */
S=loadLocal();
st('Sincronizzo…');render();tplLabel();sync();
};
