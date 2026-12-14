function show(title,ic,body,foot='',cls=''){
  modal.className=cls;modal.innerHTML='<div class="dialogtop"><h2 id="modalName">'+icon(ic,23)+title+'</h2>'+ib('close','X','Schließen','round plain')+'</div><div class="dialogbody">'+body+'<div role="alert" id="err"></div></div>'+(foot?'<div class="dialogfoot">'+foot+'</div>':'');
  if(!modal.open)modal.showModal();
  modal.querySelector('.dialogbody').scrollTop=0;modal.scrollTop=0;
}
const close=()=>modal.close();
function error(txt){const e=$('#err');if(!e)return toast(txt);e.textContent=txt;e.scrollIntoView({block:'nearest'})}
function ask(title,body,action,fn,back='close'){
  okfn=fn;show(title,'CircleAlert','<p>'+body+'</p>',btn(back,'','Abbrechen')+btn('confirm','',action,'btn danger'))
}
const menu=(a,ic,title,body='')=>btn(a,ic,'<span><b>'+title+'</b>'+(body?'<small>'+body+'</small>':'')+'</span>'+icon('ChevronRight',18),'menurow');
function settings(){
  const p=progress(t);
  show('Turniereinstellungen','Settings','<div class="summary"><h3>'+esc(t.name)+'</h3><p>'+esc(t.sport)+' · '+modes[t.mode]+' · '+t.count+' Teams</p><p>'+t.duration+' Min. Spielzeit · '+t.pause+' Min. Pause</p></div>'+
    menu('visibility',t.published?'LockKeyhole':'Eye',t.published?'Privat stellen':'Auf der Startseite zeigen',t.published?'Aus der Suche entfernen und Zuschauerlink deaktivieren':'Spielplan, Ort, Teams und Ergebnisse veröffentlichen')+menu('setup','PencilLine','Turnier bearbeiten','Name, Ort, PLZ, Datum, Format und Spielzeiten')+menu('rename','Users','Teams bearbeiten','Namen und Wappen ändern')+
    menu('brand-open','PanelTop','Titelbild und Sponsoren','Bild, Logos und Links für dieses Turnier')+
    menu('duplicate','CopyPlus','Als neues Turnier kopieren','Mit denselben Teams und ohne Ergebnisse')+
    menu('export','Download','Sicherung herunterladen','Spielstände, Sponsoren und Bilder als JSON')+
    (p.done||p.active.length?menu('reset','RotateCcw','Ergebnisse zurücksetzen'):'')+menu('remove','Trash2','Turnier löschen'))
}
const examples=['8 Teams in 2 Gruppen, danach direkt ins Finale. 2 Plätze, ab 10 Uhr, 12 Minuten pro Spiel und 3 Minuten Pause.','16 Teams in 4 Gruppen, danach Viertelfinale, Halbfinale und Finale. Mit Spiel um Platz 3.','6 Teams, jeder gegen jeden auf einem Platz. Start um 9:30 Uhr, 10 Minuten je Spiel.','8 Teams in zwei Gruppen, danach Gewinner- und Verlierergruppe. 2 Plätze ab 11 Uhr.','12 Teams in 4 Gruppen ohne Finalrunde.'];
const roundLabels={2:'Direkt ins Finale',4:'Halbfinale',8:'Viertelfinale',16:'Achtelfinale'};
function roundRequest(text){
  const words=text.toLowerCase().replace(/\s+/g,' ');
  const third=words.match(/\b(?:(ohne|kein(?:e|en|es)?)\s+)?(?:(?:ein|das)\s+)?(?:spiel um (?:den )?(?:platz (?:3|drei)|(?:3\.?|dritten) platz)|kleine[s]? finale|platzierungsspiel|bronzespiel)\b/);
  const rounds=third?words.replace(third[0],' '):words;
  const direct=/\b(?:(?:ohne|kein(?:e|en|es)?) (?:ein |das )?halbfinal\w*|(?:direkt|gleich|nur|sofort) (?:ins |das |im |ein )?(?:finale?|endspiel)|direktes finale?)\b/.test(rounds);
  const requested=direct?2:/\b(?:achtel[\s-]*final\w*|achtel-)/.test(rounds)?16:
    /\b(?:viertel[\s-]*final\w*|viertel-)/.test(rounds)?8:/\bhalb[\s-]*final\w*/.test(rounds)?4:
    /\b(?:finale?|endspiel)\b/.test(rounds)?2:undefined;
  return {requested,bronze:third?!third[1]:undefined,groupWinners:/\b(?:nur (?:die )?gruppensieger|jeweils (?:der )?gruppensieger)\b/.test(rounds)}
}
function qualificationHint(d){
  if(d.mode!=='groups')return '';
  const top=qualifiersPerGroup(d),size=knockoutSize(d);
  if(size===2)return 'Die beiden Gruppensieger spielen direkt im Finale.'+(d.bronze?' Die Gruppenzweiten spielen um Platz 3.':'');
  const who=top===1?'Die Gruppensieger':'Die besten '+top+' Teams jeder Gruppe';
  return who+' erreichen das '+roundLabels[size]+' ('+size+' Teams).'
}
function aiPanel(){
  show('KI-Assistent','Sparkles','<p>Beschreibe dein Turnier. Ich schlage dir einen Spielplan vor, den du vor dem Start anpassen kannst.</p>'+
    '<textarea id="prompt" rows="4" maxlength="1600" aria-label="Turnier beschreiben" placeholder="Z. B. Sommerfest mit 8 Teams auf 2 Plätzen, Vorrunde und Finale ab 10 Uhr …">'+esc(aiText)+'</textarea><h4>Beispiele zum Ausprobieren</h4><div class="examples">'+examples.map((txt,i)=>btn('example:'+i,'',txt,'example')).join('')+'</div>'+
    info('LockKeyhole','Die KI erkennt den Spielmodus. Zahlen, Namen, Zeiten und Finalrunden liest die App nach festen Regeln aus. Die Auswertung erfolgt lokal. Erst beim Erstellen wird das Turnier in deinem Konto gespeichert.'),
    btn('new','','Manuell planen','link')+'<span class="fill"></span>'+btn('generate','Sparkles','Plan erstellen','btn primary'),'aiDialog')
  $('#prompt').focus()
}
function generate(){
  aiText=$('#prompt').value.trim();
  const a=parsePlan(aiText),round=roundRequest(aiText);
  if(round.groupWinners||round.requested&&/\b(?:gruppen(?:phase|spiele?)?|vorrunde)\b/i.test(aiText)&&!/\bohne gruppen/i.test(aiText))a.mode='groups';
  if(!aiText||!Object.keys(a).length)return error('Beschreibe dein Turnier mit Teamzahl, Format oder Startzeit. Du kannst auch ein Beispiel auswählen.');
  if(a.count!=null&&(a.count<2||a.count>32))return error('CupPilot plant Turniere für 2 bis 32 Teams. Bitte passe die Anzahl an.');
  if(a.teams&&a.count!==a.teams.length)return error('Die Teamliste und die Anzahl der Teams stimmen nicht überein.');
  const d={...defaults(),...a,published:true};
  const zipCity=aiText.match(/(?:^|\s)(\d{4,5})\s+([A-ZÄÖÜ][a-zA-ZäöüÄÖÜß-]+)\b/u);
  d.city=zipCity?.[2]||a.place||'';d.zip=zipCity?.[1]||aiText.match(/\bPLZ\s*:?\s*(\d{4,5})\b/i)?.[1]||'';d.place='';

  if(d.count>32||a.groups!=null&&![2,4,8].includes(a.groups))return error('Für die Finalrunde sind 2, 4 oder 8 Gruppen möglich. Insgesamt können bis zu 32 Teams mitspielen.');
  if(!a.mode)d.mode=a.groups?'groups':d.count<=5?'league':'groups';
  if(d.mode==='split'){d.groups=2;if(!a.count)d.count=8}
  if(d.mode==='groups'&&!a.count)d.count=Math.max(8,4*(a.groups||2),round.requested||0);
  if(!a.fields)d.fields=d.count<=5?1:2;
  if(!a.groups&&d.mode!=='split')d.groups=Math.min(defaultGroups(d.count),round.requested||8);
  if(d.mode==='groups'){
    if(!validGroups(d.count).includes(d.groups))return error('Jede Gruppe braucht mindestens zwei Teams. Bitte passe die Anzahl der Teams oder Gruppen an.');
    d.knockoutSize=round.requested??(round.groupWinners?d.groups:d.groups*2);
    if(!allowedKnockouts(d.count,d.groups).includes(d.knockoutSize)||round.groupWinners&&d.knockoutSize!==d.groups){
      return error(d.knockoutSize===2?'Für ein direktes Finale brauchst du zwei Gruppen. Jeweils der Gruppensieger kommt weiter.':
        'Diese Finalrunde passt nicht zur Team- oder Gruppenzahl. Aus jeder Gruppe müssen gleich viele Teams weiterkommen.')
    }
    if(d.knockoutSize===2)d.bronze=false;
  }
  if(round.bronze!==undefined)d.bronze=round.bronze;
  if(!['groups','ko'].includes(d.mode)||d.count<4)d.bronze=false;
  if(!a.name)d.name=(a.sport&&a.sport!=='Sonstiges'?a.sport+'turnier':'Mein Turnier');
  draft=d;draft.origin='ai';draft.inferred=Object.keys(a);
  setupForm()
}
function setupForm(){
  const d=draft,edit=d.origin==='edit',ai=d.origin==='ai';
  const field=(title,name,type='text',attrs='')=>'<label>'+title+'<input type="'+type+'" name="'+name+'" value="'+esc(d[name])+'" '+attrs+'></label>';
  const select=(title,name,options)=>'<label>'+title+'<select name="'+name+'">'+options.map(([v,k])=>opt(v,k,d[name])).join('')+'</select></label>';
  const aiBox=ai?'<div class="aidraft">'+icon('Sparkles')+'<div><b>Vorschlag aus deiner Beschreibung</b><p>Fehlende Angaben sind vorbelegt. Prüfe den Spielmodus und die Zeiten, bevor du die Teams festlegst.</p></div></div>':edit?'':btn('ai','Sparkles','Mit KI planen','btn ai');
  show(edit?'Turnier bearbeiten':ai?'Dein Turnierplan':'Neues Turnier',ai?'Sparkles':'Trophy',aiBox+
    '<form id="setup"><div class="formgrid basics">'+field('Turniername','name','text','placeholder="z. B. Stadtpokal" maxlength="65" required')+
    select('Sportart','sport',sports.map(s=>[s,s]))+field('Datum','date','date','required')+field('Spielstätte (optional)','place','text','placeholder="z. B. Sportpark" maxlength="80"')+
    field('Ort','city','text','placeholder="z. B. Wien" maxlength="70" autocomplete="address-level2"')+field('PLZ','zip','text','placeholder="z. B. 1020" inputmode="numeric" pattern="[0-9]{4,5}" maxlength="5" autocomplete="postal-code" title="Vier oder fünf Ziffern"')+
    '</div><div class="public-choice"><label class="check"><input type="checkbox" name="published" '+(d.published?'checked':'')+'>Auf der Startseite veröffentlichen</label><p id="visibilityNote"></p></div><div class="formgrid schedule">'+
    field('Anzahl Teams','count','number','min="2" max="32" required')+select('Spielmodus','mode',Object.entries(modes))+
    '<div id="groups"></div><div id="knockouts"></div><p id="qualifierNote" aria-live="polite"></p>'+field('Plätze','fields','number','min="1" max="16" required')+field('Startzeit','time','time','required')+field('Spielzeit in Min.','duration','number','min="1" max="180" required')+field('Pause in Min.','pause','number','min="0" max="120" required')+'</div>'+
    '<label id="bronze" class="check"><input type="checkbox" name="bronze" '+(d.bronze?'checked':'')+'>Spiel um Platz 3</label><div id="estimate"></div></form>',
    btn(ai?'ai':'close','',ai?'Zurück':'Abbrechen','link')+'<span class="fill"></span>'+btn('nextform','Users','Teams festlegen','btn primary'),'wide')
  const form=$('#setup');form.addEventListener('submit',e=>{e.preventDefault();toTeams()});form.oninput=previewForm;
  previewForm();
}
function readForm(){
  const form=$('#setup'),data=new FormData(form);
  const mode=data.get('mode');
  return {...draft,name:data.get('name').trim(),date:data.get('date'),time:data.get('time'),place:data.get('place').trim(),city:data.get('city').trim(),zip:data.get('zip').trim(),published:data.has('published'),sport:data.get('sport'),mode,count:+data.get('count'),duration:+data.get('duration'),pause:+data.get('pause'),fields:+data.get('fields'),groups:mode==='split'?2:+(data.get('groups')||draft.groups),knockoutSize:data.has('knockoutSize')?+data.get('knockoutSize'):undefined,bronze:data.has('bronze')}
}
function previewForm(ev){
  const c=$('#setup').elements, n=+c.count.value;
  const visible=c.published.checked
  c.city.required=c.zip.required=visible
  $('#visibilityNote').textContent=visible?'Ort und PLZ sind erforderlich. Teams, Spielplan und Ergebnisse sind für alle sichtbar.':'Privat in deinem Konto. Ort und PLZ sind optional.'
  c.mode.querySelector('[value=groups]').disabled=n<4;
  c.mode.querySelector('[value=group]').disabled=n<4;
  c.mode.querySelector('[value=split]').disabled=n<4||n%4!==0;
  if(n>=2&&n<4&&c.mode.value==='groups')c.mode.value='league';
  if(n>=2&&n<4&&c.mode.value==='group')c.mode.value='league';
  if(c.mode.value==='split'&&(n<4||n%4!==0))c.mode.value='league';
  const g=$('#groups'),rounds=$('#knockouts'),note=$('#qualifierNote');
  const showGroups=['groups','group'].includes(c.mode.value)&&Number.isInteger(n)&&n>=4&&n<=32;
  const showFinal=c.mode.value==='groups'&&showGroups,showSplit=c.mode.value==='split';
  const previousGroup=+(c.groups?.value||draft.groups);
  const previousSize=+(c.knockoutSize?.value||draft.knockoutSize||previousGroup*2);
  g.hidden=!showGroups;rounds.hidden=!showFinal;note.hidden=!showGroups&&!showSplit;
  if(!c.groups||ev?.target===c.count||ev?.target===c.mode){
    const valid=validGroups(n);
    g.innerHTML=showGroups?'<label>Gruppen<select name="groups">'+valid.map(k=>opt(k,k+' Gruppen',valid.includes(previousGroup)?previousGroup:defaultGroups(n))).join('')+'</select></label>':''
  }
  if(!showFinal)rounds.innerHTML='';
  else if(!c.knockoutSize||[c.groups,c.count,c.mode].includes(ev?.target)){
    const groups=+c.groups.value,sizes=allowedKnockouts(n,groups);
    const selected=ev?.target===c.groups||groups!==previousGroup||!sizes.includes(previousSize)?groups*2:previousSize;
    rounds.innerHTML='<label>Start der Finalrunde<select name="knockoutSize" aria-describedby="qualifierNote">'+sizes.map(size=>opt(size,roundLabels[size],selected)).join('')+'</select></label>'
  }
  if(showGroups&&ev?.target===c.knockoutSize&&+c.knockoutSize.value===2)c.bronze.checked=false;
  $('#bronze').hidden=!['groups','ko'].includes(c.mode.value)||n<4;
  const d=readForm();
  note.textContent=showFinal?qualificationHint(d):showGroups?'Jede Gruppe spielt jede gegen jede. Das Turnier endet mit den Gruppentabellen, ohne K.-o.-Runde.':showSplit?'Die obere Hälfte der Gruppen A und B bildet die Gewinnergruppe C, die untere Hälfte die Verlierergruppe D. Beide Gruppen spielen anschließend jeder gegen jeden.':'';
  if(!Number.isInteger(n)||n<2||n>32||!d.time||d.fields<1||d.fields>16||d.duration<1||d.pause<0){$('#estimate').innerHTML='';return}
  const games=draw({...d,teams:idx(n)});
  $('#estimate').innerHTML=icon('CalendarClock',19)+'<b>'+games.length+(games.length===1?' Spiel':' Spiele')+'</b> · Ende ca. '+when(d,games.at(-1).slot,true)+' Uhr'
}
function toTeams(){
  if(!$('#setup').reportValidity())return;
  const d=readForm();
  if(d.published&&!d.city)return error('Gib für die Startseite einen Ort ein.')
  if(!d.name)return error('Gib einen Turniernamen ein.');
  if(['groups','group'].includes(d.mode)&&!validGroups(d.count).includes(d.groups))return error('Bitte wähle eine passende Gruppenzahl.');
  if(d.mode==='groups'&&!allowedKnockouts(d.count,d.groups).includes(d.knockoutSize))return error('Bitte wähle eine passende Finalrunde.');
  if(d.mode==='split'&&(d.groups!==2||d.count%4!==0))return error('Für Gewinner-/Verlierergruppen brauchst du eine durch vier teilbare Teamzahl (4, 8, 12, …, 32).');
  if(!['groups','ko'].includes(d.mode)||d.count<4)d.bronze=false;
  d.teams=idx(d.count).map(i=>d.teams[i]||'Team '+(i+1));d.badges=d.teams.map((n,i)=>d.badges[i]??-1);
  draft=d;teamForm()
}
function teamForm(){
  const d=draft,just=d.origin==='rename';
  const inputs=d.teams.map((name,i)=>{
    const g=groupKeys(d).find(k=>participants(d,k).includes(i));
    return (g&&participants(d,g)[0]===i&&['groups','group','split'].includes(d.mode)?'<h4>'+groupLabel(g)+'</h4>':'')+
      '<div class="teamedit"><span class="index">'+(i+1)+'</span>'+btn('badge:'+i,'',d.badges[i]===-1?icon('Shield',23):crest(d.badges[i]),'badgebtn','title="Wappen ändern" aria-label="Wappen von Team '+(i+1)+' ändern"')+
      '<input aria-label="Name Team '+(i+1)+'" maxlength="38" type="text" value="'+esc(name)+'" data-team="'+i+'" placeholder="Team '+(i+1)+'"></div>'
  }).join('');
  show(just?'Teams bearbeiten':'Teams festlegen','Users','<p>Ändere die Namen und wähle mit einem Klick auf das Schild ein Wappen.</p><div class="inline-actions">'+btn('paste','List','Liste einfügen','link')+(!just?btn('shuffle','Shuffle','Auslosen','link'):'')+'</div><div class="teamgrid">'+inputs+'</div><div id="badgepop" hidden></div>',
    btn(just?'close':'backform','',just?'Abbrechen':'Zurück','link')+'<span class="fill"></span>'+btn('finish','Check',just||d.origin==='edit'?'Speichern':d.published?'Veröffentlichen':'Privat erstellen','btn primary'),'wide');
  $$('[data-team]').forEach(e=>e.onfocus=()=>e.select())
}
function syncTeams(){
  $$('[data-team]').forEach(el=>{draft.teams[el.dataset.team]=el.value.trim()||'Team '+(+el.dataset.team+1)})
}
function finish(){
  syncTeams();
  if(new Set(draft.teams.map(n=>n.toLowerCase())).size!==draft.count)return error('Jeder Teamname muss eindeutig sein.');
  const {origin,inferred,...v}=draft;
  if(origin==='rename'){updateItem(v,'Teams gespeichert');return}
  const schedule=draw(v);
  if(origin==='edit'){
    const structural=v.count!==t.count||v.mode!==t.mode||v.bronze!==t.bronze||
      ['groups','group'].includes(v.mode)&&(v.groups!==t.groups||v.mode==='groups'&&knockoutSize(v)!==knockoutSize(t));
    if(structural){
      v.games=schedule;
      if(t.games.some(m=>m.status))return ask('Spielplan neu erstellen?','Das neue Format setzt die bisherigen Ergebnisse zurück. Du kannst vorher unter den Einstellungen eine Sicherung herunterladen.','Neu erstellen',()=>{tab='overview';updateItem(v,'Spielplan neu erstellt')},'teamform')
    }else{
      v.games=t.games.map((m,i)=>({...m,field:schedule[i].field,slot:schedule[i].slot}));
      const active=v.games.filter(m=>m.status===1);
      if(new Set(active.map(m=>m.field)).size<active.length)return error('Die Platzänderung würde laufende Spiele auf denselben Platz legen. Bitte beende diese zuerst.')
    }
    tab='overview';updateItem(v,'Turnier gespeichert')
  }else{
    v.games=schedule;createCup(v);
  }
}
function gameEditor(id){
  const m=t.games[id];editor={id,score:m.score.slice()};
  const [a,b]=sides(t,m),ready=a!=null&&b!=null;
  const club=(i,j)=>'<div class="scoreclub">'+badge(i,54)+'<strong>'+esc(t.teams[i])+'</strong><div class="stepper">'+ib('subtract:'+j,'Minus','Punkt abziehen')+'<input type="number" aria-label="Punkte '+esc(t.teams[i])+'" min="0" max="999" inputmode="numeric" id="score'+j+'" value="'+m.score[j]+'">'+ib('add:'+j,'Plus','Punkt hinzufügen')+'</div></div>';
  show('Spiel '+(id+1)+' · '+groupLabel(m.g),'Pitch','<div class="gameinfo">'+icon('Clock3',17)+when(t,m.slot)+' Uhr · Platz '+m.field+' · '+t.duration+' Min.</div>'+
    (ready?'<div class="editmatch">'+club(a,0)+club(b,1)+'</div>':matches([m],true))+
    (!ready?info('LockKeyhole',blocked(t,m)):m.status===1?'<div class="clockcontrol">'+counter(m)+btn('pause',m.start?'Pause':'Play',m.start?'Uhr pausieren':'Uhr fortsetzen','link')+'</div>':'')+
    (ready&&m.round?info('Info','Bei Gleichstand die Entscheidung mit ins Ergebnis eintragen.'):'')+
    (m.status?btn('resetgame','RotateCcw','Spiel zurücksetzen','link dangertext'):''),
    ready?(m.status===0?btn('complete','Check','Endstand eintragen')+btn('start','Play','Spiel starten','btn primary'):m.status===1?btn('complete','Flag','Spiel beenden')+btn('interim','Check','Speichern','btn primary'):btn('complete','Check','Ergebnis speichern','btn primary')):btn('close','','Schließen'),'scoreDialog')
}
function getScores(){return [0,1].map(i=>$('#score'+i).valueAsNumber)}
function changeGame(action){
  const m=t.games[editor.id], reset=action==='resetgame',score=reset?[0,0]:getScores(),status=reset?0:action==='complete'?2:1;
  if(score.some(n=>!Number.isInteger(n)||n<0||n>999))return error('Gib pro Team eine ganze Zahl zwischen 0 und 999 ein.');
  if(status===2&&m.round&&score[0]===score[1])return error('Ein K.-o.-Spiel braucht einen Sieger. Gib das Ergebnis inklusive Entscheidung ein.');
  if(status===1&&!m.status&&blocked(t,m))return error(blocked(t,m));
  const edit={status,score,start:status===1?(m.status?m.start:Date.now()):0,elapsed:reset?0:status===2?seconds(m):m.elapsed};
  const [v,changed]=affected(t,m.id,edit);
  const fn=()=>updateItem(v,reset?'Spiel zurückgesetzt':status===2?'Endstand gespeichert':m.status?'Spielstand gespeichert':'Spiel gestartet');
  if(changed.length||reset)return ask(reset?'Spiel zurücksetzen?':'Ergebnis ändern?',(reset?'Der Spielstand und die Uhr werden zurückgesetzt. ':'')+(changed.length?'Dadurch ändern sich die Teams in '+changed.length+' Folgespiel(en). Deren Ergebnisse werden ebenfalls zurückgesetzt.':''),reset?'Zurücksetzen':'Änderung übernehmen',fn,'match:'+m.id);
  fn()
}
function startSelectedGames(){
  const ids=[...selectedGames].filter(id=>t.games[id]?.status===0)
  if(!ids.length)return error('Wähle mindestens ein geplantes Spiel aus.')
  const v=structuredClone(t),fields=new Set(),teams=new Set(),now=Date.now()
  for(const m of v.games)if(m.status===1){fields.add(m.field);sides(v,m).forEach(i=>teams.add(i))}
  for(const id of ids){
    const m=v.games[id],participants=sides(v,m),reason=blocked(v,m)
    if(reason)return error('Spiel '+(id+1)+': '+reason)
    if(fields.has(m.field)||participants.some(i=>teams.has(i)))return error('Spiel '+(id+1)+' belegt einen bereits laufenden Platz oder ein laufendes Team.')
    fields.add(m.field);participants.forEach(i=>teams.add(i))
  }
  ids.forEach(id=>Object.assign(v.games[id],{status:1,start:now,score:[0,0],elapsed:0}))
  selectedGames.clear()
  updateItem(v,ids.length===1?'Spiel gestartet':ids.length+' Spiele gleichzeitig gestartet')
}
function download(data,type,ext){
  const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');
  a.href=u;a.download=t.name.replace(/[^\p{L}\d_-]+/gu,'-')+'-'+ext;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),15000)
}
async function saveCopy(spectators){
  if(busy||!t)return
  const item=structuredClone(t),current=t
  busy=true;modal.setAttribute('aria-busy','true')
  try{
    const complete=await embedBranding(item)
    if(current!==t)return
    if(!complete)return error('Ein Bild konnte nicht geladen werden. Bitte prüfe die Verbindung und versuche es erneut.')
    if(spectators)spectator(item)
    else{download(JSON.stringify({cuppilot:1,item}),'application/json','Sicherung.json');close()}
  }catch{error('Datei konnte nicht gespeichert werden.')}
  finally{busy=false;modal.removeAttribute('aria-busy')}
}
function spectator(item){
  for(const m of item.games){m.elapsed=seconds(m);m.start=0}
  const doc=document.documentElement.cloneNode(true);
  for(const id of ['app','modal','print','toast'])doc.querySelector('#'+id).replaceChildren();
  doc.querySelector('#modal').removeAttribute('open');
  const data=document.createElement('script');data.type='application/json';data.id='snapshot';
  data.textContent=JSON.stringify({item,date:new Date().toLocaleString('de-AT',{dateStyle:'short',timeStyle:'short'})}).replaceAll('<','\\u003c');
  doc.querySelectorAll('script:not(#appScript)').forEach(s=>s.remove());doc.querySelector('#appScript').before(data);
  download('<!doctype html>\n'+doc.outerHTML,'text/html;charset=utf-8','Zuschauer.html');close()
}
function printPlan(){
  $('#print').innerHTML='<h1>'+esc(t.name)+'</h1><p>'+shortDate(t.date)+' · '+esc(t.place)+' · '+t.duration+' Min. pro Spiel · '+t.pause+' Min. Pause</p><h2>Spielplan</h2>'+matches(t.games,true)+
    groupKeys(t).map(g=>'<section><h2>'+groupLabel(g)+'</h2>'+standings(g,true)+'</section>').join('');
  close();window.print()
}
function qrCodeMarkup(url){
  const code=qrcode(0,'H')
  code.addData(url)
  code.make()
  return code.createSvgTag({cellSize:8,margin:4,scalable:true,alt:{text:'QR-Code für '+t.name},title:{text:'Turnierlink '+t.name}})
}
function printQrSheet(){
  const url=new URL(urlFor(t.id),location.origin).href
  const header=brandSource(t.header)
  const results=t.games.filter(m=>m.status===2).sort((a,b)=>b.slot-a.slot||b.id-a.id).slice(0,8).map(m=>{
    const [a,b]=sides(t,m)
    return '<tr><td>'+when(t,m.slot)+'</td><td>'+(a==null?'—':esc(t.teams[a]))+' : '+(b==null?'—':esc(t.teams[b]))+'</td><td>'+m.score[0]+':'+m.score[1]+'</td></tr>'
  }).join('')
  const ranking=endRanking().map(r=>'<tr><td>'+r.place+'</td><td>'+(r.team==null?'—':esc(t.teams[r.team]))+'</td><td>'+(r.note?esc(r.note):'—')+'</td></tr>').join('')
  const sponsors=(t.sponsors||[]).filter(s=>typeof s?.name==='string'&&s.name.trim()).slice(0,8).map(s=>{
    const logo=brandSource(s.logo)
    return '<span class="qr-sponsor">'+(logo?'<img alt="" src="'+esc(logo)+'">':'')+'<b>'+esc(s.name.trim())+'</b></span>'
  }).join('')
  $('#print').innerHTML='<article class="qr-sheet">'+
    '<header class="qr-header'+(header?' has-cover':'')+'"'+(header?' style="background-image:url(&quot;'+esc(header)+'&quot;)"':'')+'><h1>'+esc(t.name)+'</h1><p>'+shortDate(t.date)+' · '+esc(addressOf(t)||t.place||'Turnier')+'</p></header>'+
    '<section class="qr-summary"><h2>Ergebnisse</h2><table class="qr-table"><thead><tr><th>Zeit</th><th>Spiel</th><th>Ergebnis</th></tr></thead><tbody>'+(results||'<tr><td colspan="3">Noch keine Ergebnisse</td></tr>')+'</tbody></table></section>'+
    '<section class="qr-summary"><h2>Tabelle</h2><table class="qr-table"><thead><tr><th>Platz</th><th>Team</th><th>Hinweis</th></tr></thead><tbody>'+ranking+'</tbody></table></section>'+
    '<section class="qr-code"><h2>Live-Turnier öffnen</h2><div class="qr-image">'+qrCodeMarkup(url)+'</div><p>'+esc(url)+'</p></section>'+
    '<footer class="qr-sponsors"><h3>Sponsoren</h3>'+(sponsors||'<span class="qr-sponsor"><b>Keine Sponsoren hinterlegt</b></span>')+'</footer>'+
  '</article>'
  close();window.print()
}
$('#importfile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file||!user||frozen||tv)return;
  let v,original
  try{
    if(file.size>36e6)throw Error()
    const parsed=JSON.parse(await file.text())
    v=validate(parsed);original=parsed.item
  }catch{return error('Diese Datei ist keine gültige CupPilot-Sicherung.')}
  busy=true
  try{await restoreBranding(v,original)}
  catch(e){return error(e.message||'Die Bilder oder Sponsoren konnten nicht geladen werden.')}
  finally{busy=false}
  await createCup(v,'Als privates Turnier importiert. Laufende Uhren sind pausiert.')
}
function forecast(){
  const {m,a,b,p,count}=estimate(t);
  const row=(i,pc)=>'<div class="forecast">'+side(i,34)+'<b>'+pc+' %</b></div><div class="track"><span style="width:'+pc+'%"></span></div>';
  show('KI-Prognose','Sparkles','<p>Spiel '+(m.id+1)+' · '+groupLabel(m.g)+' · Platz '+m.field+'</p>'+row(a,p)+row(b,100-p)+
    '<p>Geschätzte Siegchance, falls das Spiel mit einem Sieger endet. Ein Remis bleibt möglich.</p>'+info('Info','Das Bradley-Terry-Modell lernt aus '+count+' beendeten Spielen dieses Turniers. Es berücksichtigt die Stärke der bisherigen Gegner. Live-Stände fließen nicht ein. Bei wenigen Spielen ist die Prognose besonders unsicher.'),btn('close','','Verstanden','btn primary'))
}
function help(){
  show('Hilfe & Daten','CircleHelp','<details open><summary>Wie starte ich mein Turnier?</summary><p>Wähle „Neues Turnier“ oder beschreibe es im KI-Assistenten. Du kannst 2 bis 32 Teams und bis zu 16 Plätze eintragen.</p></details>'+
    '<details><summary>Wie wähle ich die Finalrunde?</summary><p>Wähle „Gruppen + K.-o.“ und die Anzahl der Gruppen. Unter „Start der Finalrunde“ stehen alle passenden Runden vom Achtelfinale bis zum Finale. Aus jeder Gruppe kommen gleich viele Teams weiter. Bei zwei Gruppen kannst du die Gruppensieger direkt im Finale spielen lassen. Auf Wunsch spielen die Gruppenzweiten um Platz 3.</p></details>'+
    '<details><summary>Wie leite ich ein Spiel?</summary><p>Öffne eine Paarung im Spielplan und starte die Uhr oder trage direkt den Endstand ein. Ein gespeicherter Zwischenstand zählt für die Live-Tabelle. Am Ende der Spielzeit stoppt die Uhr. Beende das Spiel, sobald der Stand feststeht.</p></details>'+
    '<details><summary>Was ist öffentlich?</summary><p>Öffentliche Turniere erscheinen mit Spielort, Teams und Ergebnissen in der Suche. Auch Titelbild, Sponsoren und deren Links sind sichtbar. Dein Benutzername bleibt privat. Ein privates Turnier siehst nur du unter „Meine Turniere“. Über das Zahnrad kannst du die Sichtbarkeit ändern.</p></details>'+
    '<details><summary>Wie füge ich Sponsoren hinzu?</summary><p>Öffne dein Turnier und wähle im Zahnrad „Titelbild und Sponsoren“. Du kannst bis zu zwölf Sponsoren mit Namen, Logo und Link eintragen. Ohne eigenes Bild wird das Stadion angezeigt.</p></details>'+
    '<details><summary>Wie funktioniert die Anmeldung?</summary><p>Du brauchst dein Passwort und den aktuellen Code deiner Authenticator-App. Wenn du das Gerät verlierst, kannst du stattdessen einen unbenutzten Ersatzcode eingeben. Verbinde dann in „Mein Konto“ dein neues Gerät.</p></details>'+
    (user?menu('import','Upload','Sicherung importieren','Als privates Turnier im Konto speichern')+localOffer():''))
}
function share(){
  show('Turnier teilen','Share2',(t.published?menu('copylink','Link2','Live-Link kopieren','Wer den Link hat, kann Spielplan und Ergebnisse verfolgen.'):menu('visibility','Eye','Auf der Startseite zeigen','Aktiviere den öffentlichen Live-Link.'))+
    menu('snapshot','FileDown','Zuschauerdatei herunterladen','Schreibgeschützte HTML-Kopie mit aktuellem Stand ohne spätere Änderungen.')+
    menu('print','Printer','Drucken oder als PDF sichern','Spielplan und Tabellen im Druckdialog öffnen')+
    menu('tv','Monitor','Live im TV-Modus zeigen','Die Anzeige aktualisiert sich automatisch.'))
}
function go(name){tab=name;filters={};close();render();if(scrollY>150)scrollTo(0,0)}
function bindActions(e){
  const node=e.target.closest('[data-do]');if(!node)return;
  const [a,key]=node.dataset.do.split(':'),k=+key;
  if(busy)return;
  if(!frozen&&portalAction(a,key,node))return;
  if(readOnly()&&!['tab','fullscreen','exitTv','close','clear','print','print-sheet','print-qr','team','share','snapshot','tv','ai','new','nextform','backform','teamform','finish','paste','usepaste','shuffle','badge','hidebadges','usebadge','example','generate','import'].includes(a))return;
  switch(a){
    case 'close':close();break;
    case 'confirm':okfn();break;

    case 'tab':go(key);break;
    case 'clear':filters={};render();break;
    case 'bulk-clear':selectedGames.clear();render();break;
    case 'bulk-start':startSelectedGames();break;
    case 'settings':settings();break;
    case 'admin':adminPanel();break;
    case 'payments':paymentsPanel();break;
    case 'admin-role':adminUser(+key,'role');break;
    case 'admin-disable':adminUser(+key,'disable');break;
    case 'admin-publish':adminCup(key,false);break;
    case 'admin-cup-delete':ask('Turnier löschen?','Das Turnier wird dauerhaft aus der Datenbank entfernt.','Löschen',()=>adminCup(key,true),'admin');break;
    case 'admin-plan-new':planForm();break;
    case 'admin-plan':planForm(key);break;
    case 'admin-plan-cancel':adminPlanEditor=null;adminPanel(false);break;
    case 'admin-plan-delete':ask('Abo-Paket löschen?','Das Paket wird entfernt. Bestehende PayPal-Abos bleiben bei PayPal bestehen.','Löschen',async()=>{try{await request('admin/plans/'+key,'DELETE',{});await adminPanel()}catch(err){error(err.message)}},'admin');break;
    case 'help':help();break;
    case 'share':share();break;
    case 'snapshot':saveCopy(true);break;
    case 'print':printPlan();break;
    case 'print-sheet':printPlan();break;
    case 'print-qr':printQrSheet();break;
    case 'export':saveCopy(false);break;
    case 'import':$('#importfile').click();break;
    case 'tv':{
      close();const url=new URL(basePath,location.href);url.hash='tv-'+t.id;
      const w=window.open(url.href,'_blank');if(!w){tv=true;render()}break
    }
    case 'fullscreen':{
      if(document.fullscreenElement)document.exitFullscreen();else if(document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(()=>toast('Vollbild im Browser aktivieren.'));else toast('Bitte aktiviere den Vollbildmodus deines Browsers.');break
    }
    case 'exitTv':{
      if(document.fullscreenElement)document.exitFullscreen();
      if(window.opener){window.close();break}
      tv=false;toCup(t.id);break
    }
    case 'new':draft={...defaults(),city:'',zip:'',published:true,origin:'new'};setupForm();break;
    case 'ai':aiPanel();break;
    case 'example':$('#prompt').value=examples[k];$('#prompt').focus();break;
    case 'generate':generate();break;
    case 'prediction':forecast();break;
    case 'setup':draft={...structuredClone(t),origin:'edit'};setupForm();break;
    case 'duplicate':draft={...structuredClone(t),published:false,origin:'new',date:today(),name:t.name.slice(0,57)+' (Kopie)'};setupForm();break;
    case 'rename':draft={...structuredClone(t),origin:'rename'};teamForm();break;
    case 'nextform':toTeams();break;
    case 'teamform':teamForm();break;
    case 'backform':syncTeams();setupForm();break;
    case 'finish':finish();break;
    case 'shuffle':{
      syncTeams();
      for(let i=draft.count-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));for(const arr of [draft.teams,draft.badges])[arr[i],arr[j]]=[arr[j],arr[i]]}
      teamForm();break
    }
    case 'paste':{
      syncTeams();show('Teamliste einfügen','List','<p>Füge bis zu '+draft.count+' Namen ein. Trenne sie mit Kommas oder Zeilenumbrüchen. Die Liste ersetzt die Namen ab Team 1.</p><textarea id="paste" aria-label="Teamliste" rows="8" maxlength="1600" placeholder="FC Löwen&#10;SV Adler&#10;FC Alpen"></textarea>',btn('teamform','','Zurück','link')+btn('usepaste','Check','Übernehmen','btn primary'));$('#paste').focus();break
    }
    case 'usepaste':{
      const names=$('#paste').value.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
      if(!names.length||names.length>draft.count||names.some(n=>n.length>38))return error('Bitte gib 1 bis '+draft.count+' Namen mit jeweils bis zu 38 Zeichen ein.');
      names.forEach((v,i)=>draft.teams[i]=v);teamForm();break
    }
    case 'badge':{
      syncTeams();const pop=$('#badgepop');pop.hidden=false;pop.dataset.i=k;
      pop.innerHTML='<div><b>Wappen für Team '+(k+1)+'</b>'+ib('hidebadges','X','Schließen','round plain')+'</div><div>'+[-1,...idx(8)].map(i=>btn('usebadge:'+i,'',i===-1?icon('Shield',28):crest(i),'badgebtn','aria-label="'+(i===-1?'Initialen':'Wappen '+(i+1))+'"')).join('')+'</div>';break
    }
    case 'hidebadges':$('#badgepop').hidden=true;break;
    case 'usebadge':{
      const i=+$('#badgepop').dataset.i;draft.badges[i]=k;
      document.querySelector('[data-do="badge:'+i+'"]').innerHTML=k===-1?icon('Shield',23):crest(k);
      $('#badgepop').hidden=true;break
    }
    case 'team':go('games');filters.team=key;render();break;
    case 'match':gameEditor(k);break;
    case 'subscribe':subscribe(key);break;
    case 'add':case 'subtract':{
      const el=$('#score'+k);el.value=clamp(Math.round(+el.value)+(a==='add'?1:-1),0,999);break
    }
    case 'pause':{
      pauseClock(node);break
    }
    case 'interim':case 'start':case 'complete':case 'resetgame':changeGame(a);break;
    case 'remove':ask('Turnier löschen?','„'+esc(t.name)+'“ und alle dazugehörigen Ergebnisse werden aus deinem Konto und aus dem Turnierverzeichnis gelöscht.','Löschen',deleteCup,'settings');break;
    case 'reset':ask('Alle Ergebnisse zurücksetzen?','Der Spielplan und die Teams bleiben erhalten. Alle Spielstände und Uhren werden gelöscht.','Zurücksetzen',()=>updateItem({...t,games:draw(t)},'Spielstände zurückgesetzt'),'settings');break;
  }
}
document.addEventListener('click',bindActions);
document.addEventListener('click',e=>{if(e.target.closest('[data-bulk-game]'))e.stopPropagation()},true);
document.addEventListener('change',e=>{
  if(e.target.matches('[data-locale]')){
    localStorage.setItem('cuppilot.locale',e.target.value)
    document.documentElement.lang=e.target.value
    location.reload()
    return
  }
  if(e.target.matches('[data-bulk-game]')){
    const id=+e.target.dataset.bulkGame
    if(e.target.checked)selectedGames.add(id);else selectedGames.delete(id)
    render();return
  }
  const f=e.target.dataset.filter;if(!f)return;
  if(f==='group')group=e.target.value;else filters[f]=e.target.value;
  render();$('[data-filter="'+f+'"]')?.focus({preventScroll:true})
});
modal.addEventListener('click',e=>{if(!busy&&!modal.classList.contains('keepCodes')&&e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
modal.addEventListener('cancel',e=>{if(busy||modal.classList.contains('keepCodes'))e.preventDefault()});
if(frozen)render();else startPortal();
