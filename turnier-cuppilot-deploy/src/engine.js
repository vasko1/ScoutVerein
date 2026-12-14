const modes={groups:'Gruppen + Finale',group:'Gruppen ohne Finale',league:'Jeder gegen jeden (Liga)',ko:'Finalrunde (K.-o.)',split:'Gewinner-/Verlierergruppe'};
const sports=['Fußball','Futsal','Handball','Basketball','Volleyball','Sonstiges'];
const idx=n=>Array.from({length:n},(_,i)=>i), clamp=(n,l,h)=>Math.max(l,Math.min(n,h));
const pad=n=>String(n).padStart(2,'0'),letter=i=>String.fromCharCode(65+i);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const when=(t,slot,end=false)=>{
  const [h,m]=t.time.split(':').map(Number),mins=h*60+m+slot*(t.duration+t.pause)+(end?t.duration:0)
  return pad(Math.floor(mins/60)%24)+':'+pad(mins%60)+(mins>=1440?' (+'+Math.floor(mins/1440)+')':'')
}
const groupKeys=t=>t.mode==='ko'?[]:t.mode==='split'?['A','B','C','D']:['groups','group'].includes(t.mode)?idx(t.groups).map(letter):['Liga'];
const groupLabel=g=>(typeof t!=='undefined'&&t?.mode==='split'&&g==='C')?'Gewinnergruppe C':
  (typeof t!=='undefined'&&t?.mode==='split'&&g==='D')?'Verlierergruppe D':g.length===1?'Gruppe '+g:g;
const validGroups=n=>[2,4,8].filter(g=>2*g<=n);
const defaultGroups=n=>n>=24?8:n>=12?4:2;
function allowedKnockouts(count,groups){
  return validGroups(count).includes(groups)?[2,4,8,16].filter(size=>size>=groups&&size<=count):[]
}
function knockoutSize(t){
  if(t.mode==='league')return 0;
  if(t.mode==='ko')return 2**Math.ceil(Math.log2(t.count??t.teams.length));
  return t.knockoutSize??t.groups*2
}
const qualifiersPerGroup=t=>t.mode==='groups'?knockoutSize(t)/t.groups:0;
function groupRefs(t,g){
  if(t.mode!=='split'||!['A','B','C','D'].includes(g))return [];
  if(g==='A'||g==='B'){
    const n=t.teams.length,per=n/2,start=g==='A'?0:per;
    return idx(per).map(i=>start+i)
  }
  const half=t.teams.length/4,refs=[];
  for(let rank=g==='C'?1:half+1;rank<=(g==='C'?half:2*half);rank++)
    for(const key of ['A','B'])refs.push(key+rank);
  return refs
}
function groupSeeds(t,keys){
  const top=qualifiersPerGroup(t),seeds=[];
  if(top===1)return keys.map(k=>k+'1');
  // Keep the original cross-pairings for two qualifiers. Mirror the two halves
  // so that the best two teams in each group can only meet in the final.
  const ranks={2:[1],4:[1,2],8:[1,4,2,3]}[top];
  if(!ranks)throw Error('Ungültige Finalrunde');
  for(const half of [0,1])for(const rank of ranks)for(let i=0;i<keys.length;i+=2){
    const swap=(half+rank-1)%2;
    seeds.push(keys[i+swap]+rank,keys[i+1-swap]+(top+1-rank))
  }
  return seeds
}
function participants(t,g) {
  if(t.mode==='split')return groupRefs(t,g).map(ref=>resolve(t,ref)).filter(i=>i!==null);
  const keys=groupKeys(t),i=keys.indexOf(g),n=t.teams.length;
  const per=Math.floor(n/keys.length), more=n%keys.length;
  return i<0?[]:idx(per+(i<more?1:0)).map(k=>k+i*per+Math.min(i,more))
}
function robin(teams) {
  let a=teams.slice();
  if (a.length%2) a.push(-1);
  return idx(a.length-1).map(r=>{
    const row=idx(a.length/2).map(i=>[a[i],a[a.length-1-i]]).filter(p=>!p.includes(-1));
    a.splice(1,0,a.pop());
    return row
  })
}
function draw(t){
  const games=[],keys=groupKeys(t),n=t.teams.length;
  let slot=0;
  function schedule(rows){
    let j=0;
    for(const [a,b,g,round=0] of rows){
      games.push({id:games.length,a,b,g,round,slot:slot+Math.floor(j/t.fields),field:1+j%t.fields,status:0,score:[0,0],elapsed:0,start:0})
      j++
    }
    slot+=Math.ceil(j/t.fields);
  }
  if(keys.length){
    const firstKeys=t.mode==='split'?['A','B']:keys;
    const groups=firstKeys.map(g=>robin(groupRefs(t,g).length?groupRefs(t,g):participants(t,g)))
    for(let r=0;r<Math.max(...groups.map(a=>a.length));r++){
      const rows=[];
      for(let j=0;j<Math.ceil(n/2);j++) groups.forEach((a,i)=>{if(a[r]?.[j])rows.push([...a[r][j],firstKeys[i]])})
      schedule(rows)
    }
    if(t.mode==='split'){
      const pools=['C','D'].map(g=>robin(groupRefs(t,g)));
      for(let r=0;r<Math.max(...pools.map(a=>a.length));r++){
        const rows=[];
        for(let j=0;j<Math.ceil(n/2);j++) pools.forEach((a,i)=>{if(a[r]?.[j])rows.push([...a[r][j],i?'D':'C'])})
        schedule(rows)
      }
    }
  }
  if(!['league','group','split'].includes(t.mode)){
    let seeds=t.mode==='groups'?groupSeeds(t,keys):idx(n);
    let size=2**Math.ceil(Math.log2(seeds.length)),bye=size-seeds.length;
    while(size>1){
      let next=[],rows=[],r={32:'Sechzehntelfinale',16:'Achtelfinale',8:'Viertelfinale',4:'Halbfinale',2:'Finale'}[size];
  
      let c=0;
      if(size===2&&t.bronze){
        if(t.mode==='groups'&&knockoutSize(t)===2)rows.push(['A2','B2','Spiel um Platz 3',3]);
        else if(seeds.every(s=>typeof s==='string'&&s[0]==='W'))rows.push(['L'+seeds[0].slice(1),'L'+seeds[1].slice(1),'Spiel um Platz 3',3]);
      }
      for(let i=0;i<size/2;i++){
        if(Math.floor((i+1)*bye/(size/2))>Math.floor(i*bye/(size/2))) next.push(seeds[c++]);
        else {
          next.push('W'+(games.length+rows.length))
          rows.push([seeds[c++],seeds[c++],r,size])
        }
      }
      schedule(rows); seeds=next;size/=2;bye=0
    }
  }
  return games
}
function table(t,g,live=true){
  const rows=participants(t,g).map(i=>({i,games:0,w:0,d:0,l:0,for:0,against:0,diff:0,pts:0}));
  const map=new Map(rows.map(r=>[r.i,r]));
  for(const m of t.games){
    if(m.g!==g || !m.status || (!live && m.status!==2)) continue;
    sides(t,m).forEach((id,j)=>{
      const r=map.get(id),s=m.score[j],o=m.score[1-j];
      if(!r)return;
      r.games++;r.for+=s;r.against+=o;r.diff+=s-o;
      if(s>o){r.w++;r.pts+=3}else if(s===o){r.d++;r.pts++}else r.l++
    })
  }
  return rows.sort((a,b)=>b.pts-a.pts||b.diff-a.diff||b.for-a.for||a.i-b.i)
}
function resolve(t,ref,before=t.games.length){
  if(typeof ref==='number')return Number.isInteger(ref)&&ref>=0&&ref<t.teams.length?ref:null;
  if(typeof ref!=='string'||!/^(?:[WL]\d+|[A-H](?:[1-9]|1[0-6]))$/.test(ref))return null;
  const k=ref[0],p=Number(ref.slice(1));
  if(k==='W'||k==='L'){
    const m=t.games[p];
    if(!m||p>=before||!m.round||m.status!==2||m.score[0]===m.score[1])return null;
    const a=resolve(t,m.a,p),b=resolve(t,m.b,p);
    if(a===null||b===null||a===b)return null;
    return (m.score[0]>m.score[1])===(k==='W')?a:b
  }
  if(!groupKeys(t).includes(k)||t.games.some(m=>m.g===k&&m.status!==2))return null;
  return table(t,k)[p-1]?.i??null
}
const sides=(t,m)=>[resolve(t,m.a,m.id),resolve(t,m.b,m.id)];
function pending(ref){
  return ref[0]==='W'?'Sieger Spiel '+(+ref.slice(1)+1):ref[0]==='L'?'Verlierer Spiel '+(+ref.slice(1)+1):ref.slice(1)+'. Gruppe '+ref[0]
}
function blocked(t,m){
  const ids=sides(t,m);
  if(ids.includes(null))return 'Die Teilnehmer stehen nach den vorherigen Spielen fest.';
  const live=t.games.find(x=>x.id!==m.id && x.status===1 && (x.field===m.field || sides(t,x).some(id=>ids.includes(id))));
  if(live)return 'Spiel '+(live.id+1)+' läuft noch. Bitte zuerst beenden, damit Platz und Teams frei sind.'
}
function affected(t,id,edit){
  const copy={...t,games:t.games.map(m=>m.id===id?{...m,...edit}:{...m})};
  const reset=[];
  for(const m of copy.games)if((m.round||t.mode==='split')&&m.status&&m.id>id){
    const old=sides(t,t.games[m.id]),now=sides(copy,m);
    if(now.some((team,j)=>team===null||team!==old[j])){
      reset.push(m.id);Object.assign(m,{status:0,score:[0,0],start:0,elapsed:0})
    }
  }
  return [copy,reset]
}
function progress(t){
  const all=t.games.length, done=t.games.filter(m=>m.status===2).length,active=t.games.filter(m=>m.status===1);
  const next=t.games.filter(m=>m.status===0);
  const phase=done===all?'Beendet':(active[0]||next[0])?.round?(active[0]||next[0]).g:t.mode==='league'?'Liga':t.mode==='split'&&['C','D'].includes((active[0]||next[0])?.g)?'Sieger- und Verlierergruppen':'Gruppenphase';
  let winner;
  if(done===all)winner=t.mode==='league'?table(t,'Liga')[0]?.i:t.mode==='split'?table(t,'C')[0]?.i:t.mode==='group'?undefined:all?resolve(t,'W'+(all-1)):t.teams.length===1?0:undefined;
  return {all,done,active,next,phase,winner}
}
function defaults(){
  return {id:uid(),name:'',date:today(),time:'10:00',sport:'Fußball',place:'',mode:'groups',count:8,fields:2,duration:12,pause:3,groups:2,bronze:true,teams:[],badges:[]}
}
function sample(){
  const t={...defaults(),id:'sample',name:'Wiener Sommercup 2026',date:'2026-06-14',place:'Sportpark Wien',teams:['FC Löwen','SV Adler','FC Alpen','Tigers Wien','Wolfsberg','Blitz FC','Donau SC','Roter Stern'],badges:idx(8)};
  t.games=draw(t);
  const scores=[[3,0],[2,1],[2,0],[1,1],[2,1],[2,0],[1,1],[0,2],[2,1],[0,0]];
  scores.forEach((score,i)=>Object.assign(t.games[i],{score,status:i<8?2:1,elapsed:i<8?720:i===8?488:375,start:i<8?0:Date.now()}))
  return t
}
const seconds=m=>Math.max(0,Math.floor(m.elapsed+(m.start?(Date.now()-m.start)/1000:0)));
const stamp=(t,m)=>{const s=Math.min(t.duration*60,seconds(m));return pad(Math.floor(s/60))+':'+pad(s%60)};
// A regularized Bradley–Terry model, trained exclusively on completed games.
// Draws count as half a win for each team. Probabilities are conditional on a decisive outcome.
function estimate(t){
  const games=t.games.filter(m=>m.status===2).map(m=>[...sides(t,m),m.score[0]===m.score[1]?.5:m.score[0]>m.score[1]?1:0])
  const s=t.teams.map(()=>0),tot=s.slice();
  for(const [a,b] of games){tot[a]++;tot[b]++}
  for(let k=0;k<100;k++){
    const step=s.map(x=>-.85*x);
    for(const [a,b,y] of games){
      const diff=y-1/(1+Math.exp(s[b]-s[a]));step[a]+=diff;step[b]-=diff
    }
    for(let j=0;j<s.length;j++)s[j]+=step[j]/(1+.5*tot[j])
  }
  const m=t.games.find(x=>x.status!==2 && sides(t,x).every(i=>i!==null&&tot[i]>0));
  if(!m)return;
  const [a,b]=sides(t,m),p=Math.round(100/(1+Math.exp(s[b]-s[a])));
  return {m,p,a,b,count:games.length}
}
