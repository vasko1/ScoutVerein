// Server and client use the same search keys and canonical schedule.
function searchKey(value) {
  return String(value||'').trim().toLowerCase().replaceAll('ß','ss')
    .replaceAll('ä','ae').replaceAll('ö','oe').replaceAll('ü','ue')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ')
}
const cityKey=value=>searchKey(value).replaceAll('ae','a').replaceAll('oe','o').replaceAll('ue','u')
const addressOf=v=>[v.zip,v.city].filter(Boolean).join(' ')
function summaryOf(v){
  const {name,sport,date,time,city,zip,place,count,fields,mode}=v
  const p=progress(v)
  const state=p.active.length?'live':p.done===p.all?'done':p.done?'break':'planned'
  return {name,sport,date,time,city,zip,place,count,fields,mode,state}
}
function normalizeCup(v,importing=false) {
  const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
  const str=(s,max,required=false)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s)&&(!required||!!s.trim())
  if(!v||typeof v.mode!=='string'||!Object.hasOwn(modes,v.mode)||!sports.includes(v.sport)||
     !str(v.name,65,true)||!str(v.place,80)||typeof v.bronze!=='boolean'||!str(v.time,5)||
     !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)||!str(v.date,10)||!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||
     v.date.startsWith('0000-')||isNaN(Date.parse(v.date))||new Date(v.date).toISOString().slice(0,10)!==v.date)throw Error('Turnierdaten')
  const published=!importing&&v.published===true, city=v.city??'',zip=v.zip??''
  if(!str(city,70,published)||!str(zip,5)||((zip||published)&&!/^\d{4,5}$/.test(zip)))throw Error('Ort und PLZ')
  if(!valid(v.count,2,32)||!valid(v.fields,1,16)||!valid(v.duration,1,180)||!valid(v.pause,0,120)||
     ![2,4,8].includes(v.groups)||['groups','group'].includes(v.mode)&&!validGroups(v.count).includes(v.groups)||
     v.mode==='split'&&(v.groups!==2||v.count%4!==0))throw Error('Format')
  if(v.mode==='groups'&&(v.knockoutSize===null||!allowedKnockouts(v.count,v.groups).includes(knockoutSize(v))))throw Error('Finalrunde')
  if(!Array.isArray(v.teams)||v.teams.length!==v.count||v.teams.some(s=>!str(s,38,true))||
     new Set(v.teams.map(x=>x.trim().toLowerCase())).size!==v.count||
     !Array.isArray(v.badges)||v.badges.length!==v.count||v.badges.some(i=>!valid(i,-1,7)))throw Error('Teams')
  const games=draw(v)
  if(!Array.isArray(v.games)||v.games.length!==games.length)throw Error('Spielplan')
  const active=new Set(),busy=new Set(),now=Date.now()
  for(const m of games){
    const row=v.games[m.id],s=row?.score
    if(!Array.isArray(s)||s.length!==2||s.some(n=>!valid(n,0,999))||!valid(row.status,0,2)||
       row.status===2&&m.round&&s[0]===s[1]||!Number.isFinite(row.elapsed)||!Number.isFinite(row.start))throw Error('Ergebnis')
    Object.assign(m,{status:row.status,score:row.status?s.slice():[0,0],
      start:!importing&&row.status===1?clamp(Math.trunc(row.start),0,now):0,
      elapsed:row.status?clamp(importing?seconds(row):Math.floor(row.elapsed),0,v.duration*60):0})
    if(!m.status)continue
    const ids=sides({...v,games},m)
    if(ids.includes(null))throw Error('Teilnehmer')
    if(m.status===1){
      if(active.has(m.field)||ids.some(i=>busy.has(i)))throw Error('Doppelbelegung')
      active.add(m.field);ids.forEach(i=>busy.add(i))
    }
  }
  const {date,time,sport,mode,count,fields,duration,pause,groups,bronze,badges}=v
  return {name:v.name.trim(),place:v.place.trim(),city:city.trim(),zip,published,date,time,sport,mode,count,fields,duration,pause,groups,
    ...(mode==='groups'?{knockoutSize:knockoutSize(v)}:{}),bronze,teams:v.teams.map(s=>s.trim()),badges:badges.slice(),games}
}
function validate(data){
  if(data?.cuppilot!==1)throw Error('Dateiformat')
  return {...normalizeCup(data.item,true),id:uid()}
}
