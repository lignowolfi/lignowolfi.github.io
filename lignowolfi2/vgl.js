// LignoWolfi Handy – Schnellvergleich. Die Datenbank wird nur aus einer Datei auf diesem iPhone gelesen
// und nur im iPhone gespeichert (IndexedDB). Es wird nichts gesendet oder hochgeladen.
(function(){
'use strict';
const q=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const RDB=new Promise((res,rej)=>{try{const r=indexedDB.open('lignowolfi-ref',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('db'))r.result.createObjectStore('db')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}});
function rtx(mode,fn){return RDB.then(d=>new Promise((res,rej)=>{const tx=d.transaction('db',mode);const r=fn(tx.objectStore('db'));let out;if(r)r.onsuccess=()=>{out=r.result};tx.oncomplete=()=>res(out);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)}))}
const rget=k=>rtx('readonly',o=>o.get(k)),rput=(k,v)=>rtx('readwrite',o=>o.put(v,k)),rdel=k=>rtx('readwrite',o=>o.delete(k));

let LBLX=null,DB=null,WK=null,VGL=null,PROBE=null,TAB='B',JAHR=null,LAEUFT=false,STAND='',GELADEN=false,LADEN=null,AUSMESS=false,AKT=false;
// 2.9.19: Mittelkurve – Diskant von Hand gegen Bass verschieben (MSCHIEB = angezeigte Lage, MLAGE = uebernommene Lage, VGLM = Vergleich in dieser Lage)
let MLAGE=null,MSCHIEB=null,VGLM=null;
const lageAuto=()=>VGL&&VGL.bt?VGL.bt.lage:null;
function mAktiv(){if(MLAGE!=null&&AUSMESS&&PROBE&&PROBE.B&&PROBE.T)return{lage:MLAGE,mittel:mittelAus(PROBE.B,PROBE.T,MLAGE),out:VGLM&&VGLM.d===MLAGE?VGLM.out:null,hand:true};return VGL&&VGL.bt?{lage:VGL.bt.lage,mittel:VGL.bt.mittel,out:VGL.out.M,hand:false}:null}
function vglMStart(){if(MLAGE==null||!AUSMESS||!PROBE||!PROBE.B||!PROBE.T)return;if(VGLM&&VGLM.d===MLAGE&&VGLM.key===PROBE.key+'|'+PROBE.B.length+'|'+PROBE.T.length)return;VGLM={d:MLAGE,key:PROBE.key+'|'+PROBE.B.length+'|'+PROBE.T.length,out:null};worker().postMessage({typ:'vglM',key:MLAGE,M:mittelAus(PROBE.B,PROBE.T,MLAGE),minUeb:Math.max(20,+(localStorage.getItem('lwh_minueb')||40))})}

// Panel und Datei-Auswahl einhängen
const css=document.createElement('style');css.textContent=`
#vglH{position:absolute;inset:0;overflow:auto;-webkit-overflow-scrolling:touch;background:#fbfbfb;z-index:6;display:none;font-size:13px;padding-bottom:20px}
#vglH .kopf{position:sticky;top:0;background:var(--leiste);border-bottom:1px solid var(--rand);padding:6px 10px;display:flex;gap:6px;align-items:center;z-index:2}
#vglH .kopf b{margin-right:auto;font-size:15px}
#vglH .db{padding:8px 10px;color:#444;border-bottom:1px solid #ddd;line-height:1.5}
#vglH section{padding:6px 10px}
#vglH h3{font-size:12px;margin:12px 0 4px;text-transform:uppercase;letter-spacing:.05em;color:#555;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#vglH h3 button{min-height:32px;font-size:12px;text-transform:none;letter-spacing:0}
#vglH table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
#vglH th,#vglH td{border-bottom:1px solid #e3e3e3;padding:5px 4px;text-align:right;white-space:nowrap;vertical-align:top}
#vglH th{background:#f1f3f5;font-weight:600;font-size:12px}
#vglH td.l,#vglH th.l{text-align:left;white-space:normal}
#vglH tr.gut td{background:#eef7ee}
#vglH tr.cnt.wahl td{background:#cce4f7;font-weight:600}
#vglH button.abs{font-size:11px;min-height:26px;padding:0 6px;margin-left:4px;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:none}
#vglH .tabs button{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
#vglH select{font-size:13px}
#absH{pointer-events:none}
#vglH .kn{font-family:Menlo,monospace;font-size:13px;color:#000;text-decoration:underline dotted #999;touch-action:none;-webkit-touch-callout:none;display:inline-block;padding:2px 0}
#vglH .in{display:block;color:#1a4d80;font-size:11.5px;margin-top:1px}
#vglH .hinweis{color:#555;line-height:1.45}
#vglH .tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
#vglH .tabs button[aria-pressed=true]{background:var(--akzent2);border-color:var(--akzent)}
#vglPlotH{position:fixed;left:4px;right:4px;top:calc(env(safe-area-inset-top,0px) + 50px);z-index:60;display:none;background:#fff;border:1px solid #888;box-shadow:0 4px 18px rgba(0,0,0,.35);pointer-events:none}
`;document.head.appendChild(css);
const panel=document.createElement('div');panel.id='vglH';q('feld').appendChild(panel);
const plot=document.createElement('canvas');plot.id='vglPlotH';document.body.appendChild(plot);
const fin=document.createElement('input');fin.type='file';fin.id='refdatei';fin.style.display='none';document.body.appendChild(fin);
const fhin=document.createElement('input');fhin.type='file';fhin.multiple=true;fhin.style.display='none';document.body.appendChild(fhin);
const btn=document.createElement('button');btn.id='bVgl';btn.textContent='Vergleich';btn.title='Schnellvergleich mit deiner Datenbank';q('oben').appendChild(btn);

function breitenH(x){if(!META||!META.seiten[x])return null;const P=PTS[x],mm=MM(x),w=[];for(let i=1;i<P.length;i++){if(P[i][2])continue;w.push(Math.abs(P[i][1]-P[i-1][1])*mm)}if(META.richtung&&META.richtung[x]==='umgekehrt')w.reverse();return w}

function worker(){if(WK)return WK;WK=new Worker('vgl-worker.js');WK.onmessage=e=>{const m=e.data;
  if(m.typ==='stand'){STAND=m.text;const el=q('vStandH');if(el)el.textContent=m.text}
  else if(m.typ==='refs-ok'){GELADEN=true}
  else if(m.typ==='vgl-ok'){const auto=AKT;LAEUFT=false;AKT=false;VGL=m;VGLM=null;if(!auto)JAHR=null;if(!m.out[TAB])TAB=m.out.B?'B':m.out.T?'T':'M';vglMStart();if(panel.style.display==='block')zeigen()}
  else if(m.typ==='vglM-ok'){if(VGLM&&VGLM.d===m.key){VGLM.out=m.out;if(panel.style.display==='block'&&TAB==='M')zeigen()}}};
  return WK}
async function dbStart(){if(LADEN)return LADEN;LADEN=(async()=>{try{DB=await rget('referenzen')||null}catch(e){DB=null}
  if(DB){worker().postMessage({typ:'refs',refs:DB.datiert.concat(DB.undatiert)})}})();return LADEN}

// Beim Öffnen: hat sich die Messung seit dem letzten Vergleich geändert, wird neu gerechnet; gezeigt wird die Seite, die gerade gemessen wird
function neuRechnen(){if(!AUSMESS||!DB||!PROBE||LAEUFT)return;const B=breitenH('B'),T=breitenH('T');if(JSON.stringify([B,T])===JSON.stringify([PROBE.B,PROBE.T]))return;
 if(!(B&&B.length>=20)&&!(T&&T.length>=20))return;PROBE={B,T,key:typeof KEY!=='undefined'?KEY:''};AKT=true;LAEUFT=true;STAND='';worker().postMessage({typ:'vgl',B,T,minUeb:Math.max(20,+(localStorage.getItem('lwh_minueb')||40))})}
btn.onclick=async()=>{if(typeof schliesseBlatt==='function')schliesseBlatt();{const ml=typeof mlageLaden==='function'&&typeof KEY!=='undefined'&&KEY?mlageLaden():null;if(ml!==MLAGE){MLAGE=ml;VGLM=null;MSCHIEB=null}}await dbStart();neuRechnen();if(AUSMESS&&typeof side!=='undefined'&&PROBE&&PROBE[side]&&PROBE[side].length>=20&&TAB!==side){TAB=side;JAHR=null}panel.style.display='block';zeigen()};
fin.onchange=async()=>{const f=fin.files&&fin.files[0];fin.value='';if(!f)return;await dbAusPuffer(f.name,async()=>new Uint8Array(await f.arrayBuffer()))};
// Datenbank direkt vom Mini-PC (gleiche Adresse wie die App, nur im eigenen Tailscale-Netz) – ohne OneDrive
const MINIPC_DB='https://mini-pc-wh.tail46febb.ts.net:8445/LignoWolfi%20Handy%20Datenbank.lwdb';
async function dbVomMiniPC(){
 await dbAusPuffer('Mini-PC',async()=>{const ab=new AbortController();const t=setTimeout(()=>ab.abort(),20000);let r;
  try{r=await fetch(MINIPC_DB+'?t='+Date.now(),{cache:'no-store',mode:'cors',signal:ab.signal})}catch(e){throw new Error('Mini-PC nicht erreichbar. Ist Tailscale am iPhone eingeschaltet und der Mini-PC an?')}finally{clearTimeout(t)}
  if(!r.ok)throw new Error(r.status===404?'Auf dem Mini-PC liegt noch keine Datenbank. Am PC in LignoWolfi „Fürs Handy speichern…“ wählen.':'Mini-PC antwortet nicht ('+r.status+')');return new Uint8Array(await r.arrayBuffer())})}
async function dbAusPuffer(name,holen){const st=q('vEinH');if(st)st.textContent='lade '+name+' …';
  try{const buf=await holen();let t;if(buf[0]===0x1f&&buf[1]===0x8b){if(typeof DecompressionStream==='undefined')throw new Error('Dieses iPhone kann gepackte Dateien nicht öffnen – bitte iOS aktualisieren.');t=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()}else t=new TextDecoder().decode(buf);const d=JSON.parse(t);if(d.format!=='lignowolfi-referenzen'||!Array.isArray(d.datiert))throw new Error('Das ist keine LignoWolfi-Datenbank. Am PC in LignoWolfi im Schnellvergleich „Fürs Handy speichern…“ benutzen.');
   d.geladen=new Date().toISOString();d.datei=name;await rput('referenzen',d);DB=d;LADEN=Promise.resolve();VGL=null;GELADEN=false;worker().postMessage({typ:'refs',refs:DB.datiert.concat(DB.undatiert)});zeigen()}
  catch(e){if(st)st.textContent='';alert(e.message||String(e))}};

function fhZuordnen(liste){// liste: [{name,text}] -> {B,T,lbl:{B,T},fehler}
 const ser=[];for(const f of liste){let s=[];try{s=Dendro.parseFh(f.text)}catch(e){}
  if(!s.length)continue;const r=s[0];const key=String(r.name&&r.name!=='fh'?r.name:f.name.replace(/\.fh$/i,''));ser.push({key,datei:f.name,vals:r.vals,start:r.start})}
 if(!ser.length)return{fehler:'Keine lesbare .fh-Kurve gefunden (mind. 20 Ringe).'};
 const seite=s=>{const m=(s.key+' '+s.datei).match(/\d{6,8}(BT|B|T)(?![a-z])/i);return m?m[1].toUpperCase():null};
 const out={B:null,T:null,lbl:{B:'',T:''}};const rest=[];
 for(const s of ser){const k=seite(s);if(k==='T'&&!out.T){out.T=s}else if((k==='B'||k==='BT')&&!out.B){out.B=s}else rest.push(s)}
 for(const s of rest){if(!out.B)out.B=s;else if(!out.T)out.T=s}
 const r={B:null,T:null,lbl:{B:'',T:''}};for(const k of['B','T'])if(out[k]){r[k]=out[k].vals.map(v=>v>0?v:NaN);r.lbl[k]=out[k].key+(out[k].start?' (datiert '+out[k].start+'–'+(out[k].start+out[k].vals.length-1)+')':'')}
 return r}

fhin.onchange=async()=>{const fs=[...(fhin.files||[])];fhin.value='';if(!fs.length)return;const l=[];for(const f of fs)l.push({name:f.name,text:await f.text()});
 if(typeof Dendro==='undefined'){alert('Programmteil fehlt – App neu öffnen');return}const r=fhZuordnen(l);if(r.fehler){alert(r.fehler);return}
 AUSMESS=false;MSCHIEB=null;VGLM=null;LBLX={B:r.lbl.B||'Kurve 1',T:r.lbl.T||'Kurve 2'};const B=r.B,T=r.T;LAEUFT=true;STAND='';TAB=B?'B':'T';PROBE={B,T,key:''};const lx=LBLX;zeigen();LBLX=lx;worker().postMessage({typ:'vgl',B,T,minUeb:Math.max(20,+q('vMinH').value||40)})};
function zeigen(){const nt=DB?DB.datiert.filter(e=>e.tr).length:0,nd=DB?DB.datiert.length-nt:0,nu=DB?DB.undatiert.length:0;
 let h=`<div class="kopf"><b>Schnellvergleich</b><button id="vStartH">Messung vergleichen</button><button id="vZuH">Schließen</button></div>
 <div class="db">${DB?`Datenbank im iPhone: <b>${nd}</b> datierte, <b>${nu}</b> undatierte${nt?`, <b>${nt}</b> Treering Database`:''} Kurven<br><span style="color:#777">vom PC ${esc(new Date(DB.exportiert||DB.erstellt).toLocaleString('de-DE'))} · ${esc(DB.datei||'')}</span>`:'<b>Noch keine Datenbank im iPhone.</b><br>Am PC in LignoWolfi im Schnellvergleich „Fürs Handy speichern…“ wählen. Dann hier „Vom Mini-PC laden“ tippen (Tailscale muss am iPhone an sein). Sie bleibt nur in diesem iPhone.'}
 <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button id="vFhH">.fh-Datei vergleichen…</button><button id="vPcH">Vom Mini-PC laden (mit Tailscale)</button><button id="vLadH">${DB?'Aus Datei laden':'Aus Datei laden'}</button>${DB?'<button id="vDelH">Aus iPhone löschen</button>':''}<label>min. Überl. <input id="vMinH" type="number" inputmode="numeric" value="${esc(localStorage.getItem('lwh_minueb')||40)}" style="width:52px;font-size:16px"></label><span id="vEinH"></span></div></div>`;
 if(LAEUFT&&!VGL)h+=`<section><span id="vStandH">${esc(STAND||'vergleiche …')}</span></section>`;
 else if(VGL){const o=VGL.out,bt=VGL.bt;h+='<section>';if(LAEUFT)h+=`<div class="hinweis" style="background:#fff4d6;padding:4px 6px">Messung hat sich geändert – rechne neu … <span id="vStandH"></span></div>`;
  if(bt)h+=`<div class="hinweis">Bass ↔ Diskant${MLAGE!=null&&AUSMESS?' (Vorschlag)':''}: Diskant beginnt ${bt.lage>=0?bt.lage+' Ringe nach':(-bt.lage)+' Ringe vor'} dem Bass ${bt.cdi!=null?'· CDI '+Math.round(bt.cdi)+' ':''}· tBP ${bt.tbp.toFixed(1)} · tHo ${bt.tho.toFixed(1)} · GLK ${bt.glk.toFixed(0)} % · Überl. ${bt.ueb}${bt.tbp<4?' – B und T passen nicht sicher zusammen':''}</div>`+(MLAGE!=null&&AUSMESS?`<div class="hinweis" style="background:#e8f1fb;padding:3px 6px;margin-top:3px"><b>Von Hand übernommen:</b> Diskant ${MLAGE>=0?MLAGE+' Ringe nach':(-MLAGE)+' Ringe vor'} dem Bass – Mittelkurve wird in dieser Lage verglichen und gesendet</div>`:'');
  const MA=mAktiv();const oM=Object.assign({},o);if(MA&&MA.hand){oM.M=MA.out||{ringe:MA.mittel.length,_wart:true}}
  h+='<div class="tabs">'+['B','T','M'].filter(k=>oM[k]).map(k=>`<button class="vTabH" data-k="${k}" aria-pressed="${TAB===k}">${esc((LBLX||{B:'Bass',T:'Diskant'})[k]||'Mittelkurve')} (${oM[k].ringe})</button>`).join('')+`<span style="color:#777;align-self:center">${(VGL.ms/1000).toFixed(1)} s</span></div>`;
  if(TAB==='M'&&PROBE&&PROBE.B&&PROBE.T&&AUSMESS)h+=lageBox();
  const r0=oM[TAB]||oM.B||oM.T,nachT=localStorage.getItem('lwh_sort')==='tbp',r=r0&&!r0._wart&&nachT&&r0.nachTbp?Object.assign({},r0,r0.nachTbp):r0;if(r&&r._wart){h+='<div class="hinweis">vergleiche die Mittelkurve in der übernommenen Lage …</div>'}else if(r){
   const cTr=localStorage.getItem('lwh_cnttr')!=='0',CL=(cTr||!r.countInst)?r.count:r.countInst;
   h+=`<h3>Count (beste 100 nach <select id="vSortH"><option value="cdi" ${nachT?'':'selected'}>CDI</option><option value="tbp" ${nachT?'selected':''}>tBP</option></select>) <label style="text-transform:none;letter-spacing:0;font-weight:normal"><input type="checkbox" id="vCntTrH" ${cTr?'checked':''}> mit Treering Database</label></h3><table><tr><th>Endjahr</th><th>Count</th><th>bester CDI</th><th>bester tBP</th></tr>`+CL.map(c=>`<tr class="cnt ${c.count>=10?'gut':''} ${JAHR===c.endjahr?'wahl':''}" data-j="${c.endjahr}"><td>${c.endjahr}</td><td>${c.count}</td><td>${c.bestC!=null?Math.round(c.bestC):'–'}</td><td>${c.bestT.toFixed(1)}</td></tr>`).join('')+'</table><div class="hinweis" style="margin-top:4px">Endjahr antippen: unten nur diese Treffer.</div>';
   const TH='<tr><th class="l">Kurve</th><th>CDI</th><th>tBP</th><th>tHo</th><th>GLK</th><th>Üb.</th><th>Ende</th></tr>';
   const dl=JAHR!=null?r.datiert.filter(e=>e.endjahr===JAHR):r.datiert.slice(0,30);const trl=r.treering||[],tl=JAHR!=null?trl.filter(e=>e.endjahr===JAHR):trl.slice(0,30);
   h+=`<h3>Datiert – beste Treffer${JAHR!=null?` mit Endjahr ${JAHR} (${dl.length}) <button id="vAlleH">alle zeigen</button>${AUSMESS?` <button id="vDatH" style="font-weight:600">Mit Endjahr ${JAHR} datieren…</button>`:''}`:''}</h3><table>${TH}`+dl.map(e=>zeile(e,`Endjahr ${e.endjahr}`,e.endjahr)).join('')+'</table>';
   h+=`<h3>Treering Database – beste Treffer${JAHR!=null?` mit Endjahr ${JAHR} (${tl.length})`:''}</h3>`+(tl.length?`<table>${TH}`+tl.map(e=>zeile(e,`Endjahr ${e.endjahr}`,e.endjahr)).join('')+'</table>':`<div class="hinweis">${nt?'keine Treffer':'Nicht in dieser Datenbank – am PC mit LignoWolfi 2.6 neu „Fürs Handy speichern…“'}</div>`);
   h+=`<h3>Undatiert – beste Treffer</h3><table><tr><th class="l">Kurve</th><th>CDI</th><th>tBP</th><th>tHo</th><th>GLK</th><th>Üb.</th><th>Lage</th></tr>`+r.undatiert.slice(0,30).map(e=>zeile(e,`Lage ${e.lage>0?'+':''}${e.lage}`,(e.lage>0?'+':'')+e.lage)).join('')+'</table><div class="hinweis">Lage: um wie viele Ringe deine Kurve nach (+) bzw. vor (−) dem Anfang der Vergleichskurve beginnt.</div>';
   h+='<div class="hinweis" style="margin-top:8px">Finger halten auf einem Kurvennamen: beide Kurven im Vergleich. Auf „Abschnitte“: Abschnittsprüfung. Auf Bass / Diskant / Mittelkurve: deine Kurve(n).</div>'}
  h+='</section>'}
 else h+=`<section class="hinweis">${DB?'„Vergleichen“ rechnet Bass, Diskant und – wenn B und T zusammenpassen – die Mittelkurve gegen die Datenbank im iPhone.':''}</section>`;
 panel.innerHTML=h;lageVerdrahten();
 q('vZuH').onclick=()=>{panel.style.display='none'};
 q('vLadH').onclick=()=>fin.click();
 q('vPcH').onclick=()=>{if(!navigator.onLine){alert('Kein Netz – Tailscale am iPhone einschalten.');return}dbVomMiniPC().catch(e=>alert('Mini-PC nicht erreichbar. Ist Tailscale am iPhone eingeschaltet und der Mini-PC an?\n'+(e.message||e)))};
 const del=q('vDelH');if(del)del.onclick=async()=>{if(!confirm('Datenbank aus diesem iPhone löschen? (Deine Messungen bleiben.)'))return;await rdel('referenzen');DB=null;VGL=null;if(WK){WK.terminate();WK=null}LADEN=null;zeigen()};
 q('vMinH').onchange=e=>{try{localStorage.setItem('lwh_minueb',e.target.value)}catch(_){}};
 q('vFhH').onclick=()=>{if(!DB){alert('Erst die Datenbank laden');return}fhin.click()};
 q('vStartH').onclick=()=>{if(!DB){alert('Erst die Datenbank laden');return}const B=breitenH('B'),T=breitenH('T');if(!(B&&B.length>=20)&&!(T&&T.length>=20)){alert('Zu wenige Ringe gemessen (mind. 20)');return}
  LAEUFT=true;STAND='';LBLX=null;AUSMESS=true;VGLM=null;MSCHIEB=null;TAB=(typeof side!=='undefined'&&({B,T})[side]&&({B,T})[side].length>=20)?side:(B&&B.length>=20?'B':'T');PROBE={B,T,key:typeof KEY!=='undefined'?KEY:''};zeigen();worker().postMessage({typ:'vgl',B,T,minUeb:Math.max(20,+q('vMinH').value||40)})};
 panel.querySelectorAll('.vTabH').forEach(b=>{b.onclick=()=>{TAB=b.dataset.k;JAHR=null;MSCHIEB=null;zeigen()};b.addEventListener('pointerdown',ev=>{try{b.setPointerCapture(ev.pointerId)}catch(_){}eigene(b.dataset.k)});b.addEventListener('contextmenu',ev=>ev.preventDefault())});
 {const so=q('vSortH');if(so)so.onchange=e=>{try{localStorage.setItem('lwh_sort',e.target.value)}catch(_){}JAHR=null;zeigen()};const c=q('vCntTrH');if(c)c.onchange=e=>{try{localStorage.setItem('lwh_cnttr',e.target.checked?'1':'0')}catch(_){}JAHR=null;zeigen()}}
 panel.querySelectorAll('tr.cnt').forEach(tr=>tr.onclick=()=>{const j=+tr.dataset.j;JAHR=JAHR===j?null:j;zeigen()});
 const al=q('vAlleH');if(al)al.onclick=()=>{JAHR=null;zeigen()};
 const dh=q('vDatH');if(dh)dh.onclick=()=>datierenH();
 panel.querySelectorAll('button.abs').forEach(b=>{b.addEventListener('pointerdown',ev=>{ev.preventDefault();try{b.setPointerCapture(ev.pointerId)}catch(_){}abschn(b)});b.addEventListener('contextmenu',ev=>ev.preventDefault())});
 panel.querySelectorAll('.kn').forEach(sp=>{sp.addEventListener('pointerdown',ev=>{ev.preventDefault();try{sp.setPointerCapture(ev.pointerId)}catch(_){}kurven(sp)});sp.addEventListener('contextmenu',ev=>ev.preventDefault())});
}
function lageBox(){const B=PROBE.B,T=PROBE.T,auto=lageAuto();if(MSCHIEB==null)MSCHIEB=MLAGE!=null?MLAGE:(auto!=null?auto:0);const d=MSCHIEB;const v=lageWert(B,T,d);
 const st=d===MLAGE?'übernommen':d===auto?'Vorschlag':'verschoben';
 return `<div id="vLageH" style="border:1px solid #cfd6de;border-radius:8px;padding:6px 6px 8px;margin:6px 0 4px;background:#fff">
 <div style="font-weight:600;margin-bottom:4px">Lage Bass ↔ Diskant <span style="font-weight:normal;color:#555">(${st})</span></div>
 <canvas id="vLageCv" style="width:100%;height:150px;display:block"></canvas>
 <div style="font-variant-numeric:tabular-nums;margin:4px 0 6px">Diskant ${d>=0?d+' Ringe nach':(-d)+' Ringe vor'} dem Bass · ${v?'CDI '+Math.round(v.cdi)+' · tBP '+v.tbp.toFixed(1)+' · tHo '+v.tho.toFixed(1)+' · GLK '+v.glk.toFixed(0)+' % · Überl. '+v.ueb:'keine Überlappung'}</div>
 <div style="display:flex;gap:6px;flex-wrap:wrap"><button data-l="-5">◀ 5</button><button data-l="-1">◀ 1</button><button data-l="1">1 ▶</button><button data-l="5">5 ▶</button><button id="vLVorH">Vorschlag</button><button id="vLOkH" style="font-weight:600;${d===MLAGE||(MLAGE==null&&d===auto)?'':'background:var(--akzent);color:#fff;border-color:var(--akzent)'}">Übernehmen</button></div></div>`}
function lageVerdrahten(){const box=q('vLageH');if(!box)return;box.querySelectorAll('button[data-l]').forEach(b=>b.onclick=()=>{MSCHIEB+=+b.dataset.l;zeigen()});
 q('vLVorH').onclick=()=>{MSCHIEB=lageAuto();zeigen()};
 q('vLOkH').onclick=()=>{const auto=lageAuto();MLAGE=MSCHIEB===auto?null:MSCHIEB;if(typeof mlageSetzen==='function')mlageSetzen(MLAGE);VGLM=null;JAHR=null;vglMStart();zeigen()};
 lageZeichnen()}
function lageZeichnen(){const c=q('vLageCv');if(!c||!PROBE||!PROBE.B||!PROBE.T)return;const B=PROBE.B,T=PROBE.T,d=MSCHIEB;const r=c.getBoundingClientRect(),dpr=devicePixelRatio||1;const Wd=Math.max(200,r.width),Hd=150;c.width=Wd*dpr;c.height=Hd*dpr;const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#fff';g.fillRect(0,0,Wd,Hd);
 const s0=Math.min(0,d),e0=Math.max(B.length,d+T.length),m=mittelAus(B,T,d);const allv=B.concat(T).filter(v=>v>0);if(!allv.length)return;let lo=Math.log10(Math.min(...allv)),hi=Math.log10(Math.max(...allv));if(hi-lo<0.3){lo-=0.15;hi+=0.15}
 const L=4,R=4,Tp=4,Bt=14,pw=Wd-L-R,ph=Hd-Tp-Bt;const X=i=>L+(i-s0)/Math.max(1,e0-1-s0)*pw,Y=v=>Tp+ph-(Math.log10(v)-lo)/(hi-lo)*ph;
 g.fillStyle='#f3f6fa';g.fillRect(X(Math.max(0,d)),Tp,X(Math.min(B.length,d+T.length)-1)-X(Math.max(0,d)),ph);
 const lin=(a,off,col,lw)=>{g.strokeStyle=col;g.lineWidth=lw;g.beginPath();let pen=false;for(let i=0;i<a.length;i++){const v=a[i];if(!(v>0)){pen=false;continue}const xx=X(i+off),yy=Y(v);pen?g.lineTo(xx,yy):g.moveTo(xx,yy);pen=true}g.stroke()};
 lin(B,0,'#d01818',1);lin(T,d,'#1f4fbf',1);lin(m,s0,'rgba(0,0,0,.55)',1.6);
 g.font='10px -apple-system,Segoe UI,sans-serif';g.fillStyle='#d01818';g.fillText('— Bass',L,Hd-3);g.fillStyle='#1f4fbf';g.fillText('— Diskant',L+48,Hd-3);g.fillStyle='#000';g.fillText('— Mittelkurve',L+108,Hd-3)}
function zeile(e,w,letzte){const n=DB&&DB.namen&&DB.namen[e.name]||[];const ins=n.filter(x=>!x.startsWith('Dendro'));const z=ins.length?ins:n;
 const inst=z.length?z[0].replace(/\s+\[/,' [')+(z.length>1?' (+'+(z.length-1)+')':''):'';
 return `<tr class="${(e.cdi!=null?e.cdi>=20:e.tbp>=6)?'gut':''}"><td class="l"><span class="kn" data-ri="${e.ri}" data-d="${e.d}" data-k="${esc(e.name)}" data-i="${esc(inst)}" data-w="${e.cdi!=null?'CDI '+Math.round(e.cdi)+' · ':''}tBP ${e.tbp.toFixed(1)} · tHo ${e.tho.toFixed(1)} · GLK ${e.glk.toFixed(0)} % · Überl. ${e.ueb} · ${esc(w)}">${esc(e.name)}</span>${e.chrono?' (Chr.)':''} <button class="abs" data-ri="${e.ri}" data-d="${e.d}" data-k="${esc(e.name)}">Abschnitte</button>${inst?`<span class="in">${esc(inst)}</span>`:''}</td><td><b>${e.cdi!=null?Math.round(e.cdi):'–'}</b></td><td>${e.tbp.toFixed(1)}</td><td>${e.tho.toFixed(1)}</td><td>${e.glk.toFixed(0)}</td><td>${e.ueb}</td><td>${letzte}</td></tr>`}

function abschn(b){if(!DB||!VGL||typeof Dendro==='undefined')return;const refs=DB.datiert.concat(DB.undatiert);const r=refs[+b.dataset.ri];if(!r)return;
 const d=+b.dataset.d,k=TAB;const MA=mAktiv();const P=k==='M'?(MA&&MA.mittel):(PROBE&&PROBE[k]);if(!P)return;const a=Dendro.abschnitte(P,r,d);const dat=r.start!=null;
 const z=a.map(x=>{const spr=x.best!==0&&x.best!=null&&x.tbest-(x.t0||0)>=1.5;return `<tr style="${spr?'background:#fde8e6;font-weight:600':''}"><td class="l">${dat?(r.start+d+x.von)+'–'+(r.start+d+x.bis)+'<br>':''}Ring ${x.von}–${x.bis}</td><td>${x.best==null?'–':(x.best>0?'+':'')+x.best}</td><td class="l">${spr?(x.best>0?'davor fehlt vermutlich ein Ring':'davor ist vermutlich ein Ring zu viel'):'passt'}</td></tr>`}).join('');
 let el=document.getElementById('absH');if(!el){el=document.createElement('div');el.id='absH';el.style.cssText='position:fixed;left:6px;right:6px;top:calc(env(safe-area-inset-top,0px) + 50px);max-height:75vh;overflow:auto;background:#fff;border:1px solid #888;box-shadow:0 4px 18px rgba(0,0,0,.35);z-index:61;padding:10px;font-size:13px';document.body.appendChild(el)}
 el.innerHTML=`<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b style="flex:1">Abschnittsprüfung gegen ${esc(b.dataset.k)}</b></div><table style="width:100%;border-collapse:collapse"><tr><th class="l">Abschnitt</th><th>Verschiebung</th><th class="l">Hinweis</th></tr>${z}</table>`;
 el.style.display='block'}
function weg(){plot.style.display='none';const a=document.getElementById('absH');if(a)a.style.display='none'}
addEventListener('pointerup',weg);addEventListener('pointercancel',weg);addEventListener('blur',weg);
document.addEventListener('visibilitychange',weg);

// Datieren: Startjahre je Seite aus dem gewählten Endjahr; gemerkt im iPhone, „Fertig“ sendet dann datierte .fh/.rwl
function datierenH(){if(!VGL||!AUSMESS||JAHR==null||!PROBE)return;const k=TAB,X=JAHR,MA=mAktiv(),o=k==='M'?(MA&&MA.out):VGL.out[k];if(!o)return;const nachT=localStorage.getItem('lwh_sort')==='tbp';const r=nachT&&o.nachTbp?Object.assign({},o,o.nachTbp):o;const c=(r.count||[]).find(c=>c.endjahr===X)||{};
 const d={X,k};if(k==='M'){const bt=MA;if(!bt)return;const s0=Math.min(0,bt.lage),m0=X-bt.mittel.length+1;if(PROBE.B)d.B=m0-s0;if(PROBE.T)d.T=m0+bt.lage-s0;d.BT=m0;d.BTlage=bt.lage}else{const P=PROBE[k];if(!P)return;d[k]=X-P.length+1;const alt=datLaden();if(alt&&alt.X){for(const s of['B','T'])if(s!==k&&alt[s])d[s]=alt[s]}}
 const z=['B','T'].filter(s=>d[s]).map(s=>(s==='B'?'Bass':'Diskant')+': '+d[s]+'–'+(d[s]+PROBE[s].length-1));if(d.BT)z.push('Mittelkurve BT: '+d.BT+'–'+X);
 if(!confirm('Mit Endjahr '+X+' datieren?\n\n'+z.join('\n')+'\n\nCount '+(c.count!=null?c.count:'–')+' · bester CDI '+(c.bestC!=null?Math.round(c.bestC):'–')+' · bester tBP '+(c.bestT!=null?c.bestT.toFixed(1):'–')+'\n\nRingbreiten und Kommentare bleiben unverändert. Beim Senden („Fertig“) gehen die Kurven dann mit diesen Jahren raus.'))return;
 datSetzen(d);alert('Datiert ✓\n\n'+z.join('\n')+'\n\nZum Senden: „Fertig“ → „.fh senden“ oder „.rwl senden“.')}
function eigene(k){if(!VGL||!PROBE)return;const L0=LBLX||{B:'Bass',T:'Diskant'};const S=[];let titel;
 if(k==='M'){const MA=mAktiv();const bt=MA?Object.assign({},VGL.bt||{},{lage:MA.lage,mittel:MA.mittel}):null;if(MA&&MA.hand){const v=lageWert(PROBE.B,PROBE.T,MA.lage);if(v){bt.tbp=v.tbp;bt.cdi=v.cdi}}if(!bt||!bt.mittel)return;const s0=Math.min(0,bt.lage);if(PROBE.B)S.push({v:PROBE.B,off:-s0,col:'#d01818',lw:1.1,n:L0.B,kom:AUSMESS?'B':null});if(PROBE.T)S.push({v:PROBE.T,off:bt.lage-s0,col:'#1f4fbf',lw:1.1,n:L0.T,kom:AUSMESS?'T':null});S.push({v:bt.mittel,off:0,col:'#000',lw:2,n:'Mittelkurve BT'});
  titel='Mittelkurve BT · Diskant '+(bt.lage>=0?bt.lage+' Ringe nach':(-bt.lage)+' Ringe vor')+' Bass · tBP '+bt.tbp.toFixed(1)+(bt.cdi!=null?' · CDI '+Math.round(bt.cdi):'')}
 else{const P=PROBE[k];if(!P)return;S.push({v:P,off:0,col:'#d01818',lw:1.5,n:L0[k],kom:AUSMESS?k:null});titel=L0[k]+' · '+P.length+' Ringe'}
 const W=Math.max(300,innerWidth-8),H=Math.min(Math.round(innerHeight*0.5),Math.round(W*0.7)),dpr=devicePixelRatio||1;
 plot.width=W*dpr;plot.height=H*dpr;plot.style.width=W+'px';plot.style.height=H+'px';plot.style.display='block';
 const g=plot.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#fff';g.fillRect(0,0,W,H);
 let x1=1;const allv=[];S.forEach(s=>{x1=Math.max(x1,s.off+s.v.length-1);s.v.forEach(v=>{if(v>0)allv.push(v)})});if(!allv.length)return;
 let lo=Math.log10(Math.min(...allv)),hi=Math.log10(Math.max(...allv));if(hi-lo<0.3){lo-=0.15;hi+=0.15}
 const fs=W<500?10:11,L=W<500?34:52,Rt=8,T=46,B=24,pw=W-L-Rt,ph=H-T-B;const X=x=>L+x/Math.max(1,x1)*pw,Y=v=>T+ph-(Math.log10(v)-lo)/(hi-lo)*ph;
 g.font=fs+'px -apple-system,Segoe UI,sans-serif';g.strokeStyle='#e2e2e2';g.fillStyle='#666';g.lineWidth=1;
 for(let e=Math.floor(lo);e<=Math.ceil(hi);e++)for(const m of(hi-lo<1.2?[1,2,3,4,5,6,7,8,9]:[1,2,5])){const v=m*Math.pow(10,e),lv=Math.log10(v);if(lv<lo||lv>hi)continue;const y=Y(v);g.beginPath();g.moveTo(L,y);g.lineTo(L+pw,y);g.stroke();g.textAlign='right';g.fillText(String(+v.toPrecision(2)),L-3,y+3)}
 const step=x1>300?100:x1>150?50:x1>60?20:10;g.textAlign='center';for(let x=0;x<=x1;x++){if((x+1)%step!==0)continue;const xx=X(x);g.strokeStyle='#e2e2e2';g.beginPath();g.moveTo(xx,T);g.lineTo(xx,T+ph);g.stroke();g.fillText(String(x+1),xx,T+ph+13)}
 g.strokeStyle='#999';g.strokeRect(L,T,pw,ph);
 for(const s of S){g.strokeStyle=s.col;g.lineWidth=s.lw;g.beginPath();let pen=false;for(let i=0;i<s.v.length;i++){const v=s.v[i];if(!(v>0)){pen=false;continue}const xx=X(i+s.off),yy=Y(v);if(pen)g.lineTo(xx,yy);else g.moveTo(xx,yy);pen=true}g.stroke()}
 // kommentierte Ringe: blaue senkrechte Striche unter der Kurve, Text klein am unteren Rand
 for(const s of S){if(!s.kom||typeof komListe!=='function')continue;const KL=komListe(s.kom);g.strokeStyle='#1f6fd1';g.fillStyle='#1f6fd1';g.lineWidth=1.5;g.font=(fs-1)+'px -apple-system,Segoe UI,sans-serif';g.textAlign='center';for(const c of KL){const v=s.v[c.i];const xx=X(c.i+s.off);const yy=v>0?Y(v):T+ph/2;g.beginPath();g.moveTo(xx,Math.min(T+ph,yy+6));g.lineTo(xx,T+ph);g.stroke();g.fillText(c.text.length>8?c.text.slice(0,8)+'…':c.text,xx,T+ph-3)}g.textAlign='left'}
 g.textAlign='left';g.fillStyle='#000';g.font='bold '+(fs+2)+'px -apple-system,Segoe UI,sans-serif';g.fillText(titel,6,16);
 g.font=fs+'px -apple-system,Segoe UI,sans-serif';let lx=6;for(const s of S){g.fillStyle=s.col;const t='— '+s.n;g.fillText(t,lx,33);lx+=g.measureText(t).width+14}}
function kurven(sp){if(!DB||!VGL)return;const refs=DB.datiert.concat(DB.undatiert);const r=refs[+sp.dataset.ri];if(!r)return;
 const d=+sp.dataset.d,k=TAB;const MA=mAktiv();const P=k==='M'?(MA&&MA.mittel):(PROBE&&PROBE[k]);if(!P||!r.vals)return;
 const W=Math.max(300,innerWidth-8),H=Math.min(Math.round(innerHeight*0.55),Math.round(W*0.75)),dpr=devicePixelRatio||1;
 plot.width=W*dpr;plot.height=H*dpr;plot.style.width=W+'px';plot.style.height=H+'px';plot.style.display='block';
 const g=plot.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const R=r.vals,pl=P.length,rl=R.length,x0=Math.min(0,-d),x1=Math.max(pl-1,rl-1-d);
 let sl=0,n=0;for(let i=Math.max(0,-d);i<Math.min(pl,rl-d);i++){const a=P[i],b=R[i+d];if(a>0&&b>0){sl+=Math.log(a)-Math.log(b);n++}}const f=n?Math.exp(sl/n):1;
 const allv=[];P.forEach(v=>{if(v>0)allv.push(v)});R.forEach(v=>{if(v>0)allv.push(v*f)});if(!allv.length)return;
 let lo=Math.log10(Math.min(...allv)),hi=Math.log10(Math.max(...allv));if(hi-lo<0.3){lo-=0.15;hi+=0.15}
 const fs=W<500?10:11,L=W<500?34:52,Rt=8,T=86,B=26,pw=W-L-Rt,ph=H-T-B;
 const X=x=>L+(x-x0)/Math.max(1,x1-x0)*pw,Y=v=>T+ph-(Math.log10(v)-lo)/(hi-lo)*ph;
 const dat=r.start!=null,yr=x=>r.start+d+x;
 g.fillStyle='#f3f6fa';g.fillRect(X(Math.max(0,-d)),T,X(Math.min(pl,rl-d)-1)-X(Math.max(0,-d)),ph);
 g.font=fs+'px -apple-system,Segoe UI,sans-serif';g.strokeStyle='#e2e2e2';g.fillStyle='#666';g.lineWidth=1;
 for(let e=Math.floor(lo);e<=Math.ceil(hi);e++)for(const m of(hi-lo<1.2?[1,2,3,4,5,6,7,8,9]:[1,2,5])){const v=m*Math.pow(10,e),lv=Math.log10(v);if(lv<lo||lv>hi)continue;const y=Y(v);g.beginPath();g.moveTo(L,y);g.lineTo(L+pw,y);g.stroke();g.textAlign='right';g.fillText(String(+v.toPrecision(2)),L-3,y+3)}
 const span=x1-x0,step=span>300?100:span>150?50:span>60?20:10;g.textAlign='center';
 for(let x=x0;x<=x1;x++){const lab=dat?yr(x):x+1;if(lab%step!==0)continue;const xx=X(x);g.strokeStyle='#e2e2e2';g.beginPath();g.moveTo(xx,T);g.lineTo(xx,T+ph);g.stroke();g.fillText(String(lab),xx,T+ph+13)}
 g.strokeStyle='#999';g.strokeRect(L,T,pw,ph);
 const linie=(arr,off,mul,col,lw)=>{g.strokeStyle=col;g.lineWidth=lw;g.beginPath();let pen=false;for(let i=0;i<arr.length;i++){const v=arr[i]*mul;if(!(v>0)){pen=false;continue}const xx=X(i-off),yy=Y(v);if(pen)g.lineTo(xx,yy);else g.moveTo(xx,yy);pen=true}g.stroke()};
 linie(R,d,f,'#1f4fbf',1.2);linie(P,0,1,'#d01818',1.4);
 const lbl=(LBLX||{B:'Bass',T:'Diskant'})[k]||'Mittelkurve';
 g.textAlign='left';g.fillStyle='#000';g.font='bold '+(fs+2)+'px -apple-system,Segoe UI,sans-serif';g.fillText(lbl+' ↔ '+sp.dataset.k,6,16);
 g.font=fs+'px -apple-system,Segoe UI,sans-serif';g.fillStyle='#333';g.fillText(sp.dataset.w,6,31);g.fillStyle='#d01818';g.fillText('deine Kurve: '+(!LBLX&&typeof KEY!=='undefined'&&KEY?KEY+' ':'')+lbl+(dat?' · '+yr(0)+'–'+yr(pl-1):' · '+pl+' Ringe'),6,45);
 g.fillStyle='#1f4fbf';const ref='Referenz: '+(r.datei||r.name)+' · '+(r.ordner||'–')+' · '+(dat?r.start+'–'+(r.start+rl-1):rl+' Ringe')+(Math.abs(Math.log10(f))>0.05?' · Höhe angepasst':'');g.fillText(ref.length>110?ref.slice(0,108)+'…':ref,6,59);
 if(sp.dataset.i){g.fillStyle='#1a4d80';const t=sp.dataset.i;g.fillText(t.length>90?t.slice(0,88)+'…':t,6,73)}
 g.textAlign='right';g.fillStyle='#d01818';g.fillText('— '+lbl,W-Rt-70,16);g.fillStyle='#1f4fbf';g.fillText('— Ref.',W-Rt,16)}
})();
