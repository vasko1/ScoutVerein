const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const app=$('#app'),modal=$('#modal'),KEY='cuppilot.data.1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const icon=(name,size=18,cls='')=>'<svg width="'+size+'" height="'+size+'" class="icon '+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
const btn=(a,ic,txt,cls='btn',attr='')=>'<button type="button" class="'+cls+'" data-do="'+a+'" '+attr+'>'+(ic?icon(ic):'')+txt+'</button>';
const ib=(a,ic,txt,cls='btn square')=>btn(a,ic,'',cls,'title="'+esc(txt)+'" aria-label="'+esc(txt)+'"');
const opt=(v,txt,selected)=>'<option value="'+esc(v)+'" '+(String(v)===String(selected)?'selected':'')+'>'+esc(txt)+'</option>';
const shortDate=d=>new Date(d+'T12:00:00').toLocaleDateString(currentLocale(),{day:'numeric',month:'long',year:'numeric'});
const palette=['#6341da','#126cbe','#028262','#db7512','#b12050','#283967','#008599','#9246ac'];
const snap=$('#snapshot')?JSON.parse($('#snapshot').textContent):null;
const frozen=!!snap;
let tv=!frozen&&location.hash.startsWith('#tv-'),tab='overview',group='',filters={},toastTimeout,draft,editor,okfn,aiText='',stale=false,selectedGames=new Set();
let t=snap?.item||null, user=null, owned=false, demo=false, busy=false, loadingToken=0;
document.documentElement.lang=currentLocale();
const readOnly=()=>tv||frozen||!!t&&!owned;
const logo='<span class="logo"><svg aria-hidden="true" width="38" height="38" viewBox="0 0 40 40"><g fill="currentColor" transform="translate(4 0) skewX(-10)"><path d="M10 5h20c0 11-2 17-8 20v5h5l1 4H12l1-4h5v-5c-5-3-8-9-8-20Z"/><path d="M11 8H1q1 14 14 14l-2-4q-6-1-7-6h6Zm18 0h10q-1 14-14 14l2-4q6-1 7-6h-6Z"/></g><path fill="white" d="m23 8-8 9h5l-2 6 9-10h-6Z"/></svg>CupPilot</span>';
function badge(i,size=30){
  if(i==null)return '<span class="crest ghost" style="--s:'+size+'px">'+icon('Shield',size*.84)+'</span>';
  const badge=t.badges[i],nm=t.teams[i]||'';
  const parts=nm.replace(/^(FC|SV|SK|SC|FK)\s+/i,'').trim().split(/\s+/);
  const initials=(parts.length>1?parts[0][0]+parts.at(-1)[0]:parts[0].slice(0,2)).toUpperCase();
  return '<span class="crest" aria-hidden="true" style="--s:'+size+'px">'+(Number.isInteger(badge)&&badge>=0?crest(badge):'<b style="background:'+palette[i%8]+'">'+esc(initials)+'</b>')+'</span>'
}
function side(ref,size=28,right=false){
  const i=resolve(t,ref);
  return '<span class="side '+(right?'right':'')+'">'+badge(i,size)+'<span>'+esc(i==null?pending(ref):t.teams[i])+'</span></span>'
}
function toast(txt){
  const el=$('#toast');el.textContent=txt;el.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.remove('show'),3700)
}
function header(){
  if(!frozen&&!tv)return portalHeader()
  return '<header><div class="wrap top">'+logo+'<span class="sep"></span><strong>'+(frozen?'Zuschaueransicht':'TV-Modus')+'</strong><span class="fill"></span>'+ib('fullscreen','Maximize','Vollbild umschalten','plain round')+(tv?btn('exitTv','X','Zurück','btn'):'')+'</div></header>'
}
function hero(p){
  const live=p.active.length>0;
  let state=live?'<span class="badge green"><i></i>Live</span>':p.done===p.all?'<span class="badge green">'+icon('Trophy',15)+'Beendet</span>':'<span class="badge glass">'+(p.done?'Pause':'Geplant')+'</span>';
  if(frozen)state='<span class="badge glass">Stand vom '+esc(snap.date)+'</span>';
  const meta=(ic,v)=>'<span>'+icon(ic,17)+esc(v)+'</span>';
  return '<section class="hero"'+headerStyle(t)+'><div class="hero-top">'+state+(p.winner==null?'<span>'+esc(p.phase)+(demo?' · Beispiel':owned?(t.published?' · Öffentlich':' · Privat'):'')+'</span>':'')+'</div><h1>'+esc(t.name)+'</h1><div class="meta">'+meta('CalendarDays',shortDate(t.date))+([addressOf(t),t.place].filter(Boolean).length?meta('MapPin',[addressOf(t),t.place].filter(Boolean).join(' · ')):'')+meta('Users',t.teams.length+' Teams')+meta('Pitch',t.fields===1?'1 Platz':t.fields+' Plätze')+'</div>'+
    (readOnly()?(!frozen&&!tv?'<div class="hero-actions">'+(demo?btn('useDemo','CopyPlus','<span>Vorlage nutzen</span>','btn glass','aria-label="Vorlage nutzen"'):btn('share','Share2','<span>Teilen</span>','btn glass','aria-label="Teilen"'))+'</div>':''):'<div class="hero-actions">'+btn('share','Share2','<span>Teilen</span>','btn glass','aria-label="Teilen"')+ib('brand-open','PanelTop','Titelbild und Sponsoren','btn glass square')+ib('settings','Settings','Turniereinstellungen','btn glass square')+'</div>')+'</section>'
}
function navbar(){
  const tabs=[['overview','LayoutGrid',tr('overview','Übersicht')],['games','CalendarDays',tr('matchSchedule','Spielplan')],...(t.mode!=='ko'?[['table','ListOrdered',tr('tables','Tabellen')]]:[]),...(['groups','ko'].includes(t.mode)?[['ko','Tree',tr('finalRound','Finalrunde')]]:[]),['teams','Users',tr('teams','Teams')]];
  return '<nav aria-label="Turnier"><div class="tabstrip">'+tabs.map(([a,ic,n])=>btn('tab:'+a,ic,n,tab===a?'tab current':'tab',tab===a?'aria-current="page"':'')).join('')+'</div>'+(readOnly()?'':btn('tv','Monitor','<span>TV-Modus</span>','tvbutton','aria-label="TV-Modus"'))+'</nav>'
}
const heading=(ic,title,end='',cls='')=>'<div class="heading '+cls+'"><h2>'+(ic?icon(ic,22):'')+title+'</h2>'+end+'</div>';
function counter(m){
  return '<span class="timer" data-clock="'+m.id+'"><i></i><span>'+stamp(t,m)+'</span></span>'
}
function gameCard(m){
  const [a,b]=sides(t,m);
  const club=i=>'<span class="club">'+badge(i,56)+'<strong>'+esc(t.teams[i])+'</strong></span>';
  const card='<span class="gamebar"><span>'+icon('Pitch',17)+'Platz '+m.field+'<em>·</em>'+groupLabel(m.g)+'</span>'+counter(m)+'</span><span class="duel">'+club(a)+'<span class="bigscore '+(Math.max(...m.score)>99?'three':Math.max(...m.score)>9?'two':'')+'">'+m.score[0]+'<b>:</b>'+m.score[1]+'</span>'+club(b)+'</span>';
  return readOnly()?'<div class="box livecard">'+card+'</div>':btn('match:'+m.id,'',card+'<span class="editline">'+icon('PencilLine',16)+'Ergebnis eintragen</span>','box livecard')
}
function matchRow(m,passive=false){
  const score=m.status?m.score[0]+' : '+m.score[1]:'vs.';
  const txt='<span class="when"><strong>'+when(t,m.slot)+'</strong><small>Platz '+m.field+'</small></span><span class="sides">'+side(m.a,29,true)+'<span class="score st'+m.status+'">'+score+'</span>'+side(m.b,29)+'</span><span class="stage">'+(m.status===1?counter(m):groupLabel(m.g))+'</span>';
  if(readOnly()||passive)return '<div class="matchrow passive">'+txt+'</div>';
  const selectable=m.status===0&&sides(t,m).every(i=>i!==null)
  return '<div class="bulkrow">'+(selectable?'<label class="bulkcheck" title="Spiel für Mehrfachstart auswählen"><input type="checkbox" data-bulk-game="'+m.id+'" '+(selectedGames.has(m.id)?'checked':'')+'><span>Spiel '+(m.id+1)+' auswählen</span></label>':'')+
    btn('match:'+m.id,'',txt+icon('ChevronRight',17),'matchrow','title="Spiel '+(m.id+1)+' bearbeiten"')+'</div>'
}
function matches(rows,passive=false){
  return rows.length?'<div class="box rows">'+rows.map(m=>matchRow(m,passive)).join('')+'</div>':empty('CalendarDays','Keine passenden Spiele','Ändere die Filter, um weitere Spiele zu sehen.')
}
const empty=(ic,name,body,action='')=>'<div class="empty box">'+icon(ic,32)+'<h3>'+name+'</h3><p>'+body+'</p>'+action+'</div>';
const info=(ic,content)=>'<div class="hint">'+icon(ic,18)+'<span>'+content+'</span></div>';
function standings(g,full=false){
  const rows=table(t,g),qual=t.mode==='groups';
  const result=rows.map((r,j)=>'<tr><td class="'+(qual&&j<qualifiersPerGroup(t)?'qual':'')+'">'+(j+1)+'</td><td><span class="side">'+badge(r.i,28)+'<span>'+esc(t.teams[r.i])+'</span></span></td><td>'+r.games+'</td>'+(full?'<td class="extra">'+r.w+'</td><td class="extra">'+r.d+'</td><td class="extra">'+r.l+'</td>':'')+'<td>'+r.for+':'+r.against+'</td><td class="'+(r.diff>0?'pos':'')+'">'+(r.diff>0?'+':'')+r.diff+'</td><td><strong>'+r.pts+'</strong></td></tr>').join('');
  return '<div class="box standings"><table><thead><tr><th>#</th><th>Team</th><th>Sp.</th>'+(full?'<th class="extra">S</th><th class="extra">U</th><th class="extra">N</th>':'')+'<th>Tore</th><th>+/-</th><th>Pkt.</th></tr></thead><tbody>'+result+'</tbody></table>'+(qual?'<div class="legend"><i></i>Qualifikation für die Finalrunde</div>':'')+'</div>'
}
function endRanking(){
  const p=progress(t)
  if(p.done!==p.all)return []
  if(t.mode==='league')return table(t,'Liga').map((r,i)=>({place:i+1,team:r.i,note:'Liga'}))
  if(t.mode==='group'){
    const all=groupKeys(t).flatMap(g=>table(t,g).map(r=>({...r,g})))
      .sort((a,b)=>b.pts-a.pts||b.diff-a.diff||b.for-a.for||a.i-b.i)
    return all.map((r,i)=>({place:i+1,team:r.i,note:groupLabel(r.g)}))
  }
  if(t.mode==='split'){
    const top=table(t,'C').map((r,i)=>({place:i+1,team:r.i,note:'Gewinnergruppe C'}))
    const low=table(t,'D').map((r,i)=>({place:top.length+i+1,team:r.i,note:'Verlierergruppe D'}))
    return [...top,...low]
  }
  const used=new Set(),out=[]
  const final=t.games.find(m=>m.round===2)
  if(final&&final.status===2){
    const [a,b]=sides(t,final)
    if(a!=null&&b!=null){
      const winner=final.score[0]>final.score[1]?a:b
      const loser=winner===a?b:a
      out.push({place:1,team:winner,note:'Finale'})
      out.push({place:2,team:loser,note:'Finale'})
      used.add(winner);used.add(loser)
    }
  }
  const bronze=t.games.find(m=>m.round===3&&m.status===2)
  if(bronze){
    const [a,b]=sides(t,bronze)
    if(a!=null&&b!=null){
      const winner=bronze.score[0]>bronze.score[1]?a:b
      const loser=winner===a?b:a
      out.push({place:3,team:winner,note:'Spiel um Platz 3'})
      out.push({place:4,team:loser,note:'Spiel um Platz 3'})
      used.add(winner);used.add(loser)
    }
  }
  const stats=t.teams.map((_,i)=>({i,for:0,against:0,diff:0,w:0,d:0,l:0,elim:999}))
  for(const m of t.games){
    if(m.status!==2)continue
    const [a,b]=sides(t,m)
    if(a==null||b==null)continue
    const sa=m.score[0],sb=m.score[1]
    stats[a].for+=sa;stats[a].against+=sb;stats[a].diff+=sa-sb
    stats[b].for+=sb;stats[b].against+=sa;stats[b].diff+=sb-sa
    if(sa>sb){stats[a].w++;stats[b].l++} else if(sa<sb){stats[b].w++;stats[a].l++} else {stats[a].d++;stats[b].d++}
    if(m.round){
      const loser=sa>sb?b:sa<sb?a:null
      if(loser!=null)stats[loser].elim=Math.min(stats[loser].elim,m.round)
    }
  }
  const rest=stats.filter(r=>!used.has(r.i)).sort((a,b)=>
    a.elim-b.elim||b.w-a.w||b.diff-a.diff||b.for-a.for||a.i-b.i)
  let place=out.length?Math.max(...out.map(x=>x.place))+1:1
  for(const r of rest)out.push({place:place++,team:r.i,note:r.elim===999?'Vorrunde':'K.-o.-Runde'})
  return out
}
function pick(name,sel,entries,aria){
  return '<select aria-label="'+esc(aria)+'" class="pick" data-filter="'+name+'">'+entries.map(([v,k])=>opt(v,k,sel)).join('')+'</select>'
}
function compactTable(){
  const keys=groupKeys(t);
  if(!keys.includes(group))group=keys[0];
  if(!group)return '';
  return heading('','Tabelle',keys.length>1?pick('group',group,keys.map(g=>[g,groupLabel(g)]),'Gruppe wählen'):'')+standings(group)
}
function progressBar(p){
  const pct=Math.round(p.done*100/p.all);
  return '<section class="box progress"><div><strong>Turnierfortschritt</strong><strong>'+pct+' %</strong></div><div class="track"><span style="width:'+pct+'%"></span></div><div><span>'+p.done+' von '+p.all+' Spielen beendet</span><span>Ende ca. '+when(t,t.games.at(-1).slot,true)+'</span></div></section>'
}
function insight(p){
  const a=estimate(t);
  if(!a||readOnly())return '';
  const best=a.p>50?a.a:a.b,num=Math.max(a.p,100-a.p);
  return btn('prediction','','<span class="inshead">'+icon('Sparkles',19)+'KI-Prognose'+icon('ChevronRight',17)+'</span><span>'+(num>52?'<b>'+esc(t.teams[best])+'</b> geht mit '+num+' % als Favorit ins Spiel gegen '+esc(t.teams[best===a.a?a.b:a.a])+'.':'Knappes Duell zwischen <b>'+esc(t.teams[a.a])+'</b> und <b>'+esc(t.teams[a.b])+'</b>.')+'</span>','insight')
}
function overview(p){
  let left='';
  const link=btn('tab:games','','Zum Spielplan','link');
  if(p.winner!=null)left+='<div class="champion box">'+icon('Trophy',32)+'<small>Turniersieger</small>'+badge(p.winner,76)+'<h2>'+esc(t.teams[p.winner])+'</h2></div>';
  if(p.active.length)left+=heading('Radio',frozen?'Zwischenstände':'Live-Spiele','<span class="count">'+p.active.length+'</span>','broadcast')+'<div class="games-grid">'+p.active.map(gameCard).join('')+'</div>';
  if(p.next.length)left+=heading('','Nächste Spiele',link)+matches(p.next.slice(0,p.active.length?4:6));
  if(p.done)left+=heading('','Letzte Ergebnisse',!p.next.length?link:'')+matches(t.games.filter(m=>m.status===2).reverse().slice(0,4));
  return '<div class="columns"><div class="leftcol">'+left+'</div><aside>'+compactTable()+progressBar(p)+insight(p)+'</aside></div>'
}
function plan(){
  const selected=t.games.filter(m=>(!filters.stage||m.g===filters.stage)&&(!filters.status||m.status===+filters.status)&&(!filters.field||m.field===+filters.field)&&(!filters.team||sides(t,m).includes(+filters.team)));
  const controls=pick('stage',filters.stage,[['','Alle Runden'],...Array.from(new Set(t.games.map(m=>m.g))).map(g=>[g,groupLabel(g)])],'Runde')+pick('status',filters.status,[['','Alle Spiele'],['1','Live'],['0','Geplant'],['2','Beendet']],'Spielstatus')+pick('field',filters.field,[['','Alle Plätze'],...idx(t.fields).map(i=>[i+1,'Platz '+(i+1)])],'Platz')+pick('team',filters.team,[['','Alle Teams'],...t.teams.map((n,i)=>[i,n])],'Team')+(Object.values(filters).some(Boolean)?btn('clear','X','Zurücksetzen','link'):'');
  const eligible=selected.filter(m=>m.status===0&&sides(t,m).every(i=>i!==null));
  const bulk=!readOnly()&&eligible.length?'<div class="bulkbar"><span>'+selectedGames.size+' ausgewählt</span><span class="fill"></span>'+btn('bulk-clear','','Auswahl löschen','link')+btn('bulk-start','Play',selectedGames.size+' Spiele starten','btn primary')+'</div>':'';
  return heading('','Spielplan',ib('print','Printer','Spielplan drucken','plain round'))+'<div class="filters">'+controls+'</div>'+bulk+matches(selected)
}
function tables(){
  const progressNow=progress(t),finished=progressNow.done===progressNow.all
  const ranking=finished?endRanking():[]
  const keys=groupKeys(t).filter(g=>t.mode!=='split'||participants(t,g).length);
  const merged=keys.flatMap(g=>table(t,g).map(r=>({...r,g})))
    .sort((a,b)=>b.pts-a.pts||b.diff-a.diff||b.for-a.for||a.against-b.against||a.i-b.i)
  const overall=finished&&merged.length>1?'<section>'+heading('','Gesamttabelle')+
    '<div class="box standings"><table><thead><tr><th>#</th><th>Team</th><th>Sp.</th><th class="extra">S</th><th class="extra">U</th><th class="extra">N</th><th>Tore</th><th>+/-</th><th>Pkt.</th></tr></thead><tbody>'+
    merged.map((r,j)=>'<tr><td>'+(j+1)+'</td><td><span class="side">'+badge(r.i,28)+'<span>'+esc(t.teams[r.i])+'</span></span></td><td>'+r.games+'</td><td class="extra">'+r.w+'</td><td class="extra">'+r.d+'</td><td class="extra">'+r.l+'</td><td>'+r.for+':'+r.against+'</td><td class="'+(r.diff>0?'pos':'')+'">'+(r.diff>0?'+':'')+r.diff+'</td><td><strong>'+r.pts+'</strong></td></tr>').join('')+
    '</tbody></table></div></section>':''
  const finalTable=ranking.length?'<section>'+heading('','Endplatzierungen')+
    '<div class="box standings"><table><thead><tr><th>Platz</th><th>Team</th><th>Hinweis</th></tr></thead><tbody>'+
    ranking.map(r=>'<tr><td><strong>'+r.place+'</strong></td><td><span class="side">'+badge(r.team,28)+'<span>'+esc(t.teams[r.team])+'</span></span></td><td>'+esc(r.note)+'</td></tr>').join('')+
    '</tbody></table></div></section>':''
  return '<div class="fulltable">'+keys.map(g=>heading('',g==='Liga'?'Tabelle':groupLabel(g))+standings(g,true)).join('')+overall+finalTable+info('Info','Live-Spielstände zählen mit. Sieg 3 Punkte, Remis 1 Punkt. Bei Gleichstand entscheiden Tordifferenz, erzielte Tore und dann die Reihenfolge der Teams.')+'</div>'
}
function knockout(){
  const finals=t.games.filter(m=>m.round);
  const rounds=Array.from(new Set(finals.map(m=>m.round))).filter(r=>r!==3);
  const card=m=>{
    const row=(s,j)=>'<span class="bracket-team '+(m.status===2&&m.score[j]>m.score[1-j]?'won':'')+'">'+side(s)+'<b>'+(m.status?m.score[j]:'–')+'</b></span>';
    let text='<span class="gamebar">Spiel '+(m.id+1)+' · '+when(t,m.slot)+' · Platz '+m.field+(m.status===1?counter(m):'')+'</span>'+row(m.a,0)+row(m.b,1);
    return readOnly()?'<div class="box kocard">'+text+'</div>':btn('match:'+m.id,'',text,'box kocard')
  }
  return heading('','Finalrunde')+'<div class="bracket">'+rounds.map(r=>'<section><h3>'+finals.find(m=>m.round===r).g+'</h3><div>'+finals.filter(m=>m.round===r).map(card).join('')+(r===2&&finals.some(m=>m.round===3)?'<h3>Spiel um Platz 3</h3>'+card(finals.find(m=>m.round===3)):'')+'</div></section>').join('')+'</div>'
}
function teamList(){
  const keys=groupKeys(t).filter(g=>!['C','D'].includes(g)||participants(t,g).length);
  return heading('','Teams <span class="count">'+t.count+'</span>',readOnly()?'':btn('rename','PencilLine','Teams bearbeiten','btn'))+
    (keys.length?keys:['']).map(g=>'<section>'+(keys.length>1?'<h3>'+groupLabel(g)+'</h3>':'')+'<div class="teams">'+(g?participants(t,g):idx(t.count)).map(i=>btn('team:'+i,'',badge(i,44)+'<strong>'+esc(t.teams[i])+'</strong>'+icon('ChevronRight',18),'box team')).join('')+'</div></section>').join('')
}
function render(){
  const p=t&&progress(t);
  if(t&&((tab==='ko'&&!['groups','ko'].includes(t.mode))||(tab==='table'&&t.mode==='ko')))tab='overview';
  document.title=(t?t.name+' · ':'')+'CupPilot';
  if(!t)return
  const main=hero(p)+sponsorPanel()+navbar()+'<div class="content">'+({overview,games:plan,table:tables,ko:knockout,teams:teamList}[tab]||overview)(p)+'</div>'
  const caption=frozen?'Gespeicherter Stand vom '+esc(snap.date):demo?'Beispielturnier':tv||!owned?'Zuschaueransicht · Automatische Aktualisierung':t.published?'Öffentlich · Auf der Startseite sichtbar':'Privat · Nur in deinem Konto sichtbar'
  app.innerHTML=header()+'<main class="wrap">'+(!tv&&!frozen?crumb():'')+main+'<footer>'+caption+'</footer></main>';
  const on=$('.tab.current');if(on&&on.offsetLeft+on.clientWidth>on.parentElement.clientWidth)on.parentElement.scrollLeft=on.offsetLeft-16;
  tick()
}
function tick(){
  if(!t)return;
  $$('[data-clock]').forEach(el=>{
    const m=t.games[+el.dataset.clock];if(!m)return;
    const label=stamp(t,m);if(el.lastElementChild.textContent!==label)el.lastElementChild.textContent=label;
  })
}
