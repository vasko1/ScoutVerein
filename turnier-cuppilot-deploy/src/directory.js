let page='all', prior='all', query={}, feed=0, waiting, accountReady=false, exampleItems
const statusWords={live:tr('live','Live'),planned:tr('planned','Geplant'),done:tr('finished','Beendet'),break:tr('paused','Pause')}
const isDetail=()=>page==='view'
const locationParams=()=>new URLSearchParams(location.search)
const basePath=frozen?'':new URL('index.php',location.href).pathname
let csrfToken=''
const launchLink=()=>btn('auth-open','UserRound',tr('signIn','Anmelden'),'btn signin')
const directoryPath=(dest,q={})=>{
  const params=new URLSearchParams()
  if(dest==='mine')params.set('mine','1')
  for(const [k,v] of Object.entries(q))if(v)params.set(k,v)
  return basePath+(params.size?'?'+params:'')
}
const urlFor=id=>basePath+'?cup='+encodeURIComponent(id)
function portalHeader(){
  const initial=user?Array.from(user.name)[0].toUpperCase():''
  const who=user?btn('account','',esc(initial),'account','aria-label="Mein Konto" title="Mein Konto"'):launchLink()
  const navItem=(name,title,ic)=>btn(name,ic,title,'navitem '+(page===name?'active':''),page===name?'aria-current="page"':'')
  return '<header><div class="wrap top portal">'+btn('all','',logo,'brand','aria-label="CupPilot Startseite"')+
    '<div class="portnav">'+navItem('all',tr('tournaments','Turniere'),'Trophy')+navItem('mine',tr('myTournaments','Meine Turniere'),'FolderOpen')+'</div><span class="fill"></span>'+languageControl()+
    btn('payments','Heart','<span>'+tr('donations','Spenden')+'</span>','btn plain','aria-label="'+esc(tr('donations','Spenden'))+'"')+
    btn('ai','Sparkles','<span>KI-Assistent</span><span class="shortai">KI</span>','btn ai','aria-label="KI-Assistent"')+
    btn('new','Plus','<span>Turnier erstellen</span>','btn primary','aria-label="Turnier erstellen"')+
    who+'</div></header>'
}
function crumb(){
  return '<div class="crumb">'+btn(prior,'',prior==='mine'?'Meine Turniere':'Alle Turniere','link')+icon('ChevronRight',15)+'<span>'+esc(t.name)+'</span>'+(demo?'<b>Beispiel</b>':'')+'<span class="fill"></span>'+(owned?btn('visibility',t.published?'Eye':'LockKeyhole',t.published?'Öffentlich':'Privat','visibility'):'')+'</div>'
}
function legacyList(){
  try{return (JSON.parse(localStorage.getItem(KEY))?.items||[]).filter(v=>v.id!=='sample')}catch{return []}
}
function localOffer(){
  return legacyList().length?menu('legacy','HardDrive','Lokale Turniere übernehmen','Lege eine private Kopie in deinem Konto an.'):''
}
function selectLegacy(){
  const list=legacyList()
  show('Lokale Turniere','HardDrive','<p>Wähle ein altes Turnier aus diesem Browser. Die Kopie ist zunächst nur für dich sichtbar. Die ursprüngliche Fassung bleibt unverändert.</p>'+list.map((v,i)=>menu('adopt:'+i,'CopyPlus',esc(v.name),esc(v.date)+' · Privat kopieren')).join(''))
}
async function request(path,method='GET',data){
  const [route,args]=path.split('?')
  const tunnel=method==='PUT'||method==='DELETE'
  const httpMethod=tunnel?'POST':method
  const api=route.split('/').map(encodeURIComponent).join('/')
  const url=basePath+'?api='+api+(args?'&'+args:'')+(tunnel?'&_method='+encodeURIComponent(method):'')
  const headers={Accept:'application/json'},upload=data instanceof FormData
  if(method!=='GET')headers['X-CSRF-Token']=csrfToken
  if(data&&!upload)headers['Content-Type']='application/json'
  let res
  try{
    res=await fetch(url,{method:httpMethod,headers,credentials:'same-origin',cache:'no-store',body:upload?data:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(upload?45000:18000)})
  }catch{throw Error('Keine Verbindung. Prüfe dein Netzwerk und versuche es erneut.')}
  const obj=await res.json().catch(()=>({error:'Bitte lade die Seite neu und melde dich erneut an.'}))
  if(!res.ok||obj.error)throw Object.assign(Error(obj.error||'Fehler beim Laden.'),{status:res.status})
  if(obj.csrf)csrfToken=obj.csrf
  return obj
}
async function uploadBrandAsset(blob,kind){
  const form=new FormData()
  form.append('kind',kind)
  form.append('image',blob,kind==='header'?'titelbild.jpg':'logo.png')
  return (await request('media','POST',form)).path
}
function move(url,replace=false){
  if(location.pathname+location.search+location.hash!==url)history[replace?'replaceState':'pushState'](null,'',url)
}
function resetDetail(){
  tab='overview';group='';filters={};stale=false;demo=false;owned=false;tv=false;t=null;close()
}
function examplesForSearch(){
  if(exampleItems)return exampleItems
  const plus=days=>{const d=new Date();d.setDate(d.getDate()+days);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
  const cities=[
    ['Wiener Stadtcup','Wien','1020','Sportpark Prater','Fußball',0,8,'10:00',0],
    ['Grazer Hallenmasters','Graz','8010','Sporthalle Mitte','Futsal',6,12,'09:30',1],
    ['Alpenpokal U15','Salzburg','5020','Stadion Nord','Fußball',13,16,'10:00',2],
    ['Donau Handball Cup','Linz','4020','Donauhalle','Handball',20,8,'11:00',6],
    ['Franken Open','Nürnberg','90402','Arena Süd','Basketball',28,8,'09:00',3],
    ['Innsbrucker Vereinscup','Innsbruck','6020','Sportzentrum West','Fußball',-7,8,'10:00',4]
  ]
  exampleItems=cities.map(([name,city,zip,place,sport,days,count,time,badge],i)=>{
    const v={...sample(),name,city,zip,place,sport,date:plus(days),count,time,id:'demo-'+i,badge,published:false}
    if(i>0){
      while(v.teams.length<count){v.badges.push(-1);v.teams.push('Team '+(v.teams.length+1))}
      v.groups=defaultGroups(count);v.games=draw(v)
      if(days<0)v.games.forEach((g,k)=>{g.status=2;g.score=[(k%4)+2,k%2]})
    }
    return Object.assign(v,demoBranding(i))
  })
  return exampleItems
}
function demoListing(q){
  return examplesForSearch().map(v=>({...summaryOf(v),id:v.id,badge:v.badge})).filter(v=>
    (!q.city||cityKey(v.city).includes(cityKey(q.city)))&&(!q.zip||v.zip.startsWith(q.zip))&&
    (!q.q||searchKey(v.name).includes(searchKey(q.q)))&&(!q.sport||v.sport===q.sport)&&(!q.state||v.state===q.state))
}
function queryFromLocation(){
  const params=locationParams(),q={}
  for(const k of ['city','zip','q','sport','state','offset']){
    const value=(params.get(k)||'').slice(0,90)
    if(value)q[k]=value
  }
  if(!sports.includes(q.sport))delete q.sport
  if(!Object.hasOwn(statusWords,q.state))delete q.state
  q.offset=clamp(parseInt(q.offset,10)||0,0,10000000)
  q.zip=(q.zip||'').replace(/\D/g,'').slice(0,5)
  return q
}
function searchPanel(){
  const input=(key,label,placeholder,ic,attrs)=>'<label class="sfield '+key+'">'+icon(ic,21)+'<span><b>'+label+'</b><input name="'+key+'" aria-label="'+label+'" value="'+esc(query[key])+'" placeholder="'+placeholder+'" '+attrs+'></span></label>'
  return '<form id="finder" class="box" role="search">'+input('q',tr('tournamentName','Turniername'),tr('findTournaments','Turnier suchen'),'Search','type="search" maxlength="65"')+
    input('city',tr('city','Ort'),'z. B. Wien','MapPin','maxlength="70"')+
    input('zip',tr('postalCode','PLZ'),'z. B. 1020','MapPinned','type="text" inputmode="numeric" maxlength="5" pattern="[0-9]{1,5}" title="Eine bis fünf Ziffern"')+
    '<button class="btn primary" type="submit">'+icon('Search',19)+tr('search','Suchen')+'</button></form>'
}
function filterMenu(){
  const sel=(key,title,pairs)=>'<select class="pick" name="'+key+'" data-dir="'+key+'" aria-label="'+title+'">'+opt('',title,query[key])+pairs.map(([v,title])=>opt(v,title,query[key])).join('')+'</select>'
  return '<div class="dirfilters">'+sel('sport',tr('sports','Alle Sportarten'),sports.map(s=>[s,s]))+sel('state',tr('status','Spielstatus'),Object.entries(statusWords))+'</div>'
}
function listRow(v,i,example){
  const date=new Date(v.date+'T12:00:00')
  const mon=date.toLocaleString(currentLocale(),{month:'short'}).replace('.','')
  const initials=v.name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase()
  const mark=example?crest(v.badge):'<b style="background:'+palette[Array.from(v.name).reduce((a,c)=>a+c.codePointAt(0),0)%8]+'">'+esc(initials)+'</b>'
  const where=addressOf(v)
  const status='<span class="cupstate '+v.state+'">'+(v.state==='live'?'<i></i>':'')+statusWords[v.state]+'</span>'
  return '<a class="cuprow" href="'+urlFor(v.id)+'" data-cup="'+esc(v.id)+'">'+
    '<span class="dateblock"><b>'+pad(date.getDate())+'</b><span>'+esc(mon)+'</span><small>'+date.getFullYear()+'</small></span>'+
    '<span class="crest">'+mark+'</span>'+
    '<span class="cupinfo"><strong>'+esc(v.name)+'</strong><span>'+icon('MapPin',16)+esc(where||v.place||'Ort noch offen')+(where&&v.place?'<span class="venue"> · '+esc(v.place)+'</span>':'')+'</span></span>'+
    '<span class="cupsport">'+esc(v.sport)+'</span><span class="cupteams">'+icon('Users',17)+v.count+' Teams</span><span class="cuptime">'+icon('Clock3',17)+esc(v.time)+'</span>'+
    '<span class="rowbadge">'+(page==='mine'?'<span class="vislabel">'+icon(v.published?'Eye':'LockKeyhole',14)+(v.published?'Öffentlich':'Privat')+'</span>':'')+status+'</span>'+icon('ChevronRight',19,'chev')+'</a>'
}
function drawDirectory(){
  const mine=page==='mine'
  document.title=(mine?tr('myTournaments','Meine Turniere'):tr('findTournaments','Turniere finden'))+' · CupPilot'
  const intro=mine?'<div class="myIntro"><h1>'+tr('myTournaments','Meine Turniere')+'</h1>'+btn('import','Upload','Importieren','btn')+'</div>'+localOffer():
    '<section class="hero discover"><h1>'+tr('findTournaments','Turniere finden')+'</h1><p>Spielpläne und Live-Ergebnisse in deiner Nähe.</p></section>'
  app.innerHTML=portalHeader()+'<main class="wrap directory '+(mine?'my':'')+'">'+intro+searchPanel()+
    '<div class="listinghead"><div class="listingtitle"><h2 id="dirTitle">'+(mine?tr('myTournaments','Meine Turniere'):tr('tournaments','Alle Turniere'))+'</h2><span class="count" id="amount" hidden></span></div>'+filterMenu()+'</div><div class="applied" hidden></div>'+
    '<div id="results" aria-live="polite"></div><footer>'+btn('help','CircleHelp','Hilfe & Daten','plain')+'</footer></main>'
  const finder=$('#finder')
  finder.onsubmit=e=>{e.preventDefault();clearTimeout(waiting);syncQuery();loadList()}
  finder.oninput=e=>{
    if(e.target.name==='zip')e.target.value=e.target.value.replace(/[^0-9]/g,'').slice(0,5)
    clearTimeout(waiting);waiting=setTimeout(()=>{if(!isDetail()){syncQuery();loadList()}},250)
  }
  $$('.dirfilters select').forEach(el=>el.onchange=()=>{clearTimeout(waiting);syncQuery();loadList()})
  loadList()
}
function syncQuery(){
  query={}
  const fd=new FormData($('#finder'))
  for(const key of ['city','zip','q'])if(fd.get(key).trim())query[key]=fd.get(key).trim()
  $$('.dirfilters select').forEach(el=>{if(el.value)query[el.name]=el.value})
  move(directoryPath(page,query),true)
}
function loadError(err){
  return empty('CircleAlert','Laden fehlgeschlagen',esc(err.message),btn('refresh','RefreshCw','Erneut versuchen','btn'))
}
async function loadList(quiet=false){
  const root=$('#results');if(!root)return
  const token=++feed,mine=page==='mine'
  if(!quiet){
    root.setAttribute('aria-busy','true')
    if(!root.innerHTML)root.innerHTML='<div class="loading">Turniere werden geladen …</div>'
  }
  const filtersOn=['q','zip','city','sport','state'].some(k=>query[k])
  const active=$('.applied')
  active.hidden=!filtersOn
  active.innerHTML=filtersOn?btn('resetSearch','X','Filter zurücksetzen','link'):''
  try{
    let {items,total,hasEntries}=await request((mine?'mine':'cups')+'?'+new URLSearchParams(query))
    if(token!==feed||!root.isConnected)return
    const examples=!mine&&!hasEntries
    if(examples){items=demoListing(query);total=items.length}
    const title=mine?tr('myTournaments','Eigene Turniere'):examples?'Beispielturniere':filtersOn?'Suchergebnisse':tr('tournaments','Alle Turniere')
    $('#dirTitle').textContent=title
    $('#amount').hidden=false;$('#amount').textContent=total
    const off=Number(query.offset)||0
    if(!items.length&&off>0){delete query.offset;move(directoryPath(page,query),true);return loadList()}
    const html=items.length?'<div class="box cupList">'+items.map((v,i)=>listRow(v,i,examples)).join('')+'</div>'+
      (total>24?'<div class="paging">'+btn('prev','ChevronLeft','Zurück','btn',off?'':'disabled')+'<span>'+(off+1)+'–'+(off+items.length)+' von '+total+'</span>'+btn('next','','Weiter'+icon('ChevronRight',16),'btn',off+24<total?'':'disabled')+'</div>':''):
      filtersOn?empty('Search','Keine Treffer','Versuche es mit einem anderen Ort oder nur den ersten Ziffern der PLZ.',btn('resetSearch','RotateCcw','Filter zurücksetzen','btn')):
      empty('Trophy','Noch keine eigenen Turniere','Erstelle dein erstes Turnier oder importiere eine Sicherung.',btn('new','Plus','Turnier erstellen','btn primary'))
    const msg=examples?'<p class="demoNote">Sobald das erste Turnier öffentlich ist, ersetzt die echte Turnierliste diese Beispiele.</p>':''
    if(!quiet||root.dataset.result!==JSON.stringify(items)){root.innerHTML=html+msg;root.dataset.result=JSON.stringify(items)}
  }catch(err){
    if(token!==feed||!root.isConnected)return
    if(err.status===401)return refreshSession()
    if(!quiet)root.innerHTML=loadError(err)
  }finally{if(token===feed)root.removeAttribute('aria-busy')}
}
function directory(dest='all',preserve=false){
  clearTimeout(waiting);++loadingToken;++feed;resetDetail()
  const fromDetail=isDetail()
  page=dest;prior=page
  if(!preserve&&!fromDetail)query={}
  move(directoryPath(page,query))
  drawDirectory();scrollTo(0,0)
}
function viewItem(v,owner,example=false){
  const canEdit=!!owner||!!(user&&+v.owner===+user.id)||!!user?.admin
  t=v;owned=canEdit&&!tv;demo=example;page='view';render()
}
async function toCup(id,stay=false){
  clearTimeout(waiting);++feed
  const token=++loadingToken,showTv=stay&&location.hash.startsWith('#tv-')
  if(!isDetail())prior=page
  resetDetail();tv=showTv;page='view'
  if(!stay)move(urlFor(id))
  scrollTo(0,0)
  const example=examplesForSearch().find(x=>x.id===id)
  if(example)return viewItem(example,false,true)
  app.innerHTML=header()+'<div class="loading">Turnier wird geladen …</div>'
  try{
    const result=await request('cups/'+encodeURIComponent(id))
    if(token===loadingToken)viewItem(result.item,result.mine)
  }catch(err){if(token===loadingToken)missingCup(err)}
}
function missingCup(err){
  t=null;owned=false;tv=false;close()
  app.innerHTML=portalHeader()+'<main class="wrap">'+empty('Trophy','Turnier nicht verfügbar',esc(err.message),btn('all','','Alle Turniere','btn primary')+(user?'':launchLink()))+'</main>'
}
async function refreshDetail(){
  if(!t||demo||frozen||modal.open||busy||document.hidden)return
  const id=t.id,token=loadingToken
  try{
    const result=await request('cups/'+encodeURIComponent(id))
    if(token!==loadingToken||modal.open||busy||!t||t.id!==id)return
    if(result.item.rev>t.rev||result.mine!==owned&&!tv)viewItem(result.item,result.mine)
    $('#syncFail')?.remove()
  }catch(err){
    if(token!==loadingToken||!t||t.id!==id)return
    if(err.status===404||err.status===401)return missingCup(err)
    if(!$('#syncFail'))$('main')?.insertAdjacentHTML('afterbegin','<div class="hint" id="syncFail">Keine Verbindung. Der angezeigte Stand kann veraltet sein.</div>')
  }
}
function writeProblem(err){
  if(err.status===409||err.status===404)return show('Stand geändert','CircleAlert','<p>'+esc(err.message)+'</p>',btn('refresh','RefreshCw','Neu laden','btn primary'))
  if(err.status===401||err.status===403)return show('Bitte erneut anmelden','LockKeyhole','<p>Die Sitzung ist abgelaufen oder hat sich geändert. Lade die Seite neu, um fortzufahren.</p>',btn('refresh','RefreshCw','Neu laden','btn primary'))
  if(modal.open)error(err.message);else toast(err.message)
}
async function writeCup(method,v,success){
  if(busy||!user||frozen||tv)return
  if(method!=='POST'&&(!owned||v.id!==t?.id))return
  const dest='cups'+(method==='POST'?'':'/'+encodeURIComponent(v.id))
  const token=loadingToken
  busy=true;modal.setAttribute('aria-busy','true')
  try{
    let r
    try{
      r=await request(dest,method,method==='DELETE'?{rev:v.rev}:{item:v})
    }catch(err){
      if((method==='PUT'||method==='DELETE')&&err.status===404){
        r=await request('cups','POST',method==='DELETE'?{_delete:true,id:v.id,rev:v.rev}:{item:v})
      }else throw err
    }
    if(token===loadingToken)success(r.item)
  }catch(err){if(token===loadingToken)writeProblem(err)}
  finally{busy=false;modal.removeAttribute('aria-busy')}
}
function createCup(v,message){
  return writeCup('POST',v,item=>{
    clearTimeout(waiting);++feed;++loadingToken;resetDetail();prior='mine';query={};aiText=''
    move(urlFor(item.id));viewItem(item,true);scrollTo(0,0)
    toast(message||(item.published?'Dein Turnier ist auf der Startseite sichtbar.':'Privat im Konto gespeichert.'))
  })
}
function updateItem(v,message){
  return writeCup('PUT',v,item=>{t=item;close();render();toast(message)})
}
function deleteCup(){
  writeCup('DELETE',t,()=>{query={};directory('mine');toast('Turnier gelöscht.')})
}
function pauseClock(node){
  const v=structuredClone(t),m=v.games[editor.id];m.elapsed=Math.min(t.duration*60,seconds(m));m.start=m.start?0:Date.now()
  writeCup('PUT',v,item=>{t=item;node.innerHTML=m.start?icon('Pause')+'Uhr pausieren':icon('Play')+'Uhr fortsetzen';tick()})
}
function visibilityPanel(){
  if(!owned)return
  if(t.published)return ask('Privat stellen?','Dieses Turnier verschwindet aus der öffentlichen Suche. Zuschauer können den Link nicht mehr öffnen.','Privat stellen',()=>updateItem({...t,published:false},'Privat im Konto gespeichert.'))
  if(!t.city||!t.zip){draft={...structuredClone(t),origin:'edit',published:true};setupForm();return}
  show('Turnier veröffentlichen','Eye','<p>Alle können „'+esc(t.name)+'“ in '+esc(addressOf(t))+' auf der Startseite finden. Spielstätte, Teams, Spielplan, Ergebnisse, Titelbild und Sponsoren sind dann öffentlich.</p>',btn('close','','Abbrechen')+btn('publish','Eye','Veröffentlichen','btn primary'))
}
function portalAction(a,key,node){
  if(a==='refresh'){location.reload();return true}
  if(tv)return false
  if(a.startsWith('auth-')){authAction(a);return true}
  if(a.startsWith('brand-')){brandingAction(a,key,node);return true}
  if(['mine','new','ai','import','useDemo','legacy','adopt'].includes(a)&&!user){loginPrompt(a);return true}
  switch(a){
    case 'account':accountPanel();break
    case 'admin':adminPanel();break
    case 'payments':paymentsPanel();break
    case 'help':help();break
    case 'legacy':selectLegacy();break
    case 'adopt':{
      try{createCup(validate({cuppilot:1,item:legacyList()[+key]}),'Private Kopie gespeichert.')}catch{error('Die lokale Kopie kann nicht übernommen werden.')}break
    }
    case 'all':case 'mine':if(isDetail()&&prior!==a)query={};directory(a);break
    case 'visibility':visibilityPanel();break
    case 'publish':updateItem({...t,published:true},'Veröffentlicht.');break
    case 'useDemo':draft={...structuredClone(t),origin:'new',published:false,name:t.name+' (Kopie)',date:today()};setupForm();break
    case 'resetSearch':query={};move(directoryPath(page),true);drawDirectory();break
    case 'prev':case 'next':query.offset=Math.max(0,(+query.offset||0)+(a==='next'?24:-24));move(directoryPath(page,query),true);loadList();$('.listinghead').scrollIntoView();break
    case 'copylink':{
      const link=new URL(urlFor(t.id),location.origin).href
      show('Live-Link','Link2','<p>Dieser Link zeigt den aktuellen Spielplan und die Ergebnisse.</p><input aria-label="Live-Link" class="linkfield" readonly value="'+esc(link)+'">',btn('clipboard','Copy','Link kopieren','btn primary'));$('.linkfield').select();break
    }
    case 'clipboard':if(!navigator.clipboard?.writeText){error('Markierten Link bitte manuell kopieren.');break}navigator.clipboard.writeText($('.linkfield').value).then(()=>{close();toast('Link kopiert.')}).catch(()=>error('Markierten Link bitte manuell kopieren.'));break
    default:return false
  }
  return true
}
document.addEventListener('click',e=>{
  const target=e.target.closest('a[data-cup]')
  if(target&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0){e.preventDefault();toCup(target.dataset.cup)}
})
async function route(){
  const params=locationParams(),action=params.get('start'),id=location.hash.startsWith('#tv-')?location.hash.slice(4):params.get('cup')
  query=queryFromLocation();prior=params.has('mine')&&user?'mine':'all'
  const payment=params.get('payment')
  if(payment){
    if(payment==='donation'){
      try{
        await request('payments/donation/capture','POST',{orderId:params.get('order')})
        show('Danke für deine Spende','Heart','<p>Deine freiwillige PayPal-Spende wurde bestätigt.</p>',btn('close','','Fertig','btn primary'))
      }catch(err){show('Spende nicht abgeschlossen','CircleAlert','<p>'+esc(err.message)+'</p>',btn('close','','Schließen','btn primary'))}
    }else if(payment==='subscription'){
      show('PayPal-Abo freigegeben','CircleCheck','<p>PayPal bestätigt den Abo-Status per Webhook. Dieser Vorgang kann einige Minuten dauern.</p>',btn('close','','Verstanden','btn primary'))
    }else show('Zahlung abgebrochen','CircleAlert','<p>Es wurden keine Gebühren berechnet.</p>',btn('close','','Schließen','btn primary'))
    move(basePath,true)
    return
  }
  const verification=params.get('verify')
  if(verification){
    try{
    const result=await request('auth/email','POST',{token:verification})
    if(result.user){user=result.user;accountReady=true}
      move(basePath,true)
      show('E-Mail bestätigt','Mail','<p>Deine E-Mail-Adresse wurde bestätigt. Du kannst dich jetzt anmelden.</p>',btn('auth-login','','Anmelden','btn primary'))
    }catch(err){
      move(basePath,true)
      show('E-Mail nicht bestätigt','CircleAlert','<p>'+esc(err.message)+'</p>',btn('auth-login','','Zur Anmeldung','btn primary'))
    }
    return
  }
  if(id){if(action)move(urlFor(id),true);await toCup(id,true)}
  else{
    if(action==='admin'&&user?.admin){await adminPanel();return}
    resetDetail();page=prior;++loadingToken
    if(action||!user&&params.has('mine'))move(directoryPath(page,query),true)
    drawDirectory()
    if(!user&&params.has('mine'))loginPrompt('mine')
  }
  if(user){
    if(action==='new'){draft={...defaults(),city:'',zip:'',published:true,origin:'new'};setupForm()}
    if(action==='ai')aiPanel()
    if(action==='account')accountPanel()
    if(action==='admin')adminPanel()
    if(action==='import'||action==='legacy'||action==='adopt')accountPanel()
    if(action==='useDemo'&&demo)portalAction('useDemo')
  }
}
async function refreshSession(){
  try{
    const {user:next}=await request('session')
    if(accountReady&&user?.name!==next?.name){location.reload();return}
    user=next;accountReady=true
    if(next?.locale&&!localStorage.getItem('cuppilot.locale'))localStorage.setItem('cuppilot.locale',next.locale)
    document.documentElement.lang=currentLocale()
  }catch{if(!accountReady)throw Error('Anmeldestatus konnte nicht geladen werden.')}
}
async function startPortal(){
  try{await refreshSession();await route()}
  catch(err){app.innerHTML='<main class="wrap">'+loadError(err)+'</main>';return}
  window.addEventListener('popstate',route)
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
  const refresh=()=>{if(!document.hidden){if(isDetail())refreshDetail();else if(page!=='admin'&&!modal.open)loadList(true)}}
  document.addEventListener('visibilitychange',async()=>{if(!document.hidden){await refreshSession();refresh()}})
  setInterval(refresh,14000);setInterval(tick,1000)
}
