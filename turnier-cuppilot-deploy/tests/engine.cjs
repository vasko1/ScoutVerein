const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../src/engine.js'),'utf8');
vm.runInNewContext(src+'\n;('+main.toString()+')();',{console,assert:require('node:assert/strict'),Array,Map,Set,Math,Date,Object,Number,String,JSON});
function main(){
 let cases=0,matches=0,resets=0,errors=0;
 const ints=(n)=>Array.from({length:n},(_,i)=>i);
 const same=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));
 function make(n,mode,groups,fields,bronze){
  const t={...defaults(),teams:ints(n).map(i=>'T'+i),count:n,groups,fields,mode,bronze,time:'23:55'};
  t.games=draw(t);
  return t;
 }
 function checks(n,mode,groups,fields,bronze) {
  const t=make(n,mode,groups,fields,bronze), gs=t.games;
  const hasThird=bronze&&n>=4&&mode!=='league';
  const poolCount=mode==='groups'?groups:mode==='league'?1:0;
  let rr=0, next=0;
  const groupOf=[],pairs=new Set();
  for(let i=0;i<poolCount;i++){
   const k=mode==='league'?'Liga':String.fromCharCode(65+i);
   const count=Math.floor(n/poolCount)+(i<n%poolCount?1:0);
   same(participants(t,k),ints(count).map(j=>next+j));
   rr+=count*(count-1)/2;
   for(let j=next;j<next+count;j++)groupOf[j]=k;
   next+=count;
  }
  const mainCount=mode==='league'?0:mode==='ko'?n-1:groups*2-1;
  assert.equal(gs.length,rr+mainCount+Number(hasThird));
  assert.equal(gs.filter(m=>m.round===3).length,+hasThird);
  if(mode!=='league')assert.equal(gs.at(-1).round,2);
  assert.equal(progress(t).done,0);
  assert.equal(when(t,0,true),'00:07 (+1)');
  assert.equal(when(t,1),'00:10 (+1)');
  const slotfield=new Set(),slotteam=new Set(),koLosses=ints(n).map(()=>0),played=ints(n).map(()=>0), ahead=ints(n).map(()=>[0,0,0,0,0]);
  const win=[],loss=[],qualify={};
  let prev=-1;
  for(let i=0;i<gs.length;i++){
    const m=gs[i];
    assert.equal(m.id,i);
    assert.ok(m.slot===prev||m.slot===prev+1);prev=m.slot;
    assert.ok(m.field>=1&&m.field<=fields);
    assert.ok(!slotfield.has(m.slot+':'+m.field));slotfield.add(m.slot+':'+m.field);
    const ref=key=>{
      if(typeof key==='number')return key;
      if(/^[LW]/.test(key)){
       const q=Number(key.slice(1));assert.ok(q<i&&gs[q].slot<m.slot);
       return (key[0]==='W'?win:loss)[q];
      }
      return qualify[key];
    };
    const [a,b]=sides(t,m);
    same([a,b],[ref(m.a),ref(m.b)]);
    for(const z of [a,b]){
     assert.ok(Number.isInteger(z)&&z>=0&&z<n);
     assert.ok(!slotteam.has(m.slot+':'+z));slotteam.add(m.slot+':'+z);
     played[z]++;
     if(m.round && m.round!==3)assert.equal(koLosses[z],0);
    }
    if(!m.round){
      assert.equal(groupOf[a],m.g);assert.equal(groupOf[b],m.g);
      let key=Math.min(a,b)+'-'+Math.max(a,b);assert.ok(!pairs.has(key));pairs.add(key);
    }
    if(i===0||m.round)assert.equal(blocked(t,m),undefined);
    let x=(i+n+2*fields)%4,y=(i*17+groups+i%3)%3;
    if(x===y&&m.round)x++;
    m.score=[x,y];m.status=2;m.elapsed=720;
    win[i]=x>y?a:b;loss[i]=x>y?b:a;
    if(!m.round){
     for(const [z,u,v] of [[a,x,y],[b,y,x]]){
       const row=ahead[z];
       row[0]+=u>v?3:u===v?1:0;row[1]+=u-v;row[2]+=u;row[3]+=v;row[4]++;
     }
     if(i+1===rr)for(const g of new Set(groupOf)){
       const order=ints(n).filter(z=>groupOf[z]===g).sort((a,b)=>ahead[b][0]-ahead[a][0]||ahead[b][1]-ahead[a][1]||ahead[b][2]-ahead[a][2]||a-b);
       const standings=table(t,g,false);
       same(standings.map(r=>r.i),order);
       for(const row of standings)same([row.pts,row.diff,row.for,row.against,row.games],ahead[row.i]);
       qualify[g+1]=order[0];qualify[g+2]=order[1];
     }
    }else if(m.round!==3)koLosses[loss[i]]++;
  }
  assert.ok(played.every(x=>x>0));
  const result=progress(t);
  assert.equal(result.done,gs.length);assert.equal(result.phase,'Beendet');
  assert.equal(result.winner,mode==='league'?qualify.Liga1:win.at(-1));
  assert.equal(pairs.size,rr);
  if(mode!=='league'){
    assert.equal(koLosses.reduce((a,b)=>a+b),mainCount);
    assert.equal(koLosses[result.winner],0);
    assert.ok(!koLosses.some(x=>x>1));
  }
  function testReset(i,edit,dependsOnG){
    const changed=new Set();
    for(const m of gs)if(m.id>i&&m.round&&[m.a,m.b].some(ref=>typeof ref==='string'&&(/^[WL]/.test(ref)?(Number(ref.slice(1))===i||changed.has(Number(ref.slice(1)))):ref[0]===dependsOnG)))changed.add(m.id);
    const [copy,reset]=affected(t,i,edit);
    same(reset,[...changed]);
    for(const id of reset){
      const m=copy.games[id];
      same([m.status,m.score,m.start,m.elapsed],[0,[0,0],0,0]);
      assert.equal(gs[id].status,2);
    }
    assert.equal(progress(copy).done,gs.length-reset.length-(edit.status===0?1:0));
    resets++;
  }
  if(mode==='groups')testReset(0,{status:0,score:[0,0]},gs[0].g);
  if(mode!=='league'){
   const picks=gs.filter(m=>m.round===4||m.id===rr||m.round===2);
   for(const m of picks){
      testReset(m.id,{score:m.score.slice().reverse()});
      same(affected(t,m.id,{score:m.score.map(x=>x+1)})[1],[]);
   }
  }
  cases++;matches+=gs.length;
 }
 for(let n=2;n<=32;n++)for(const f of [1,2,3,4,5,6,7,8,16]){
   same(validGroups(n),[2,4,8].filter(x=>x*2<=n));
   for(const b of [true,false])for(const [mode,g] of [['ko',2],['league',2],...validGroups(n).map(g=>['groups',g])]){
    try{checks(n,mode,g,f,b)}catch(err){console.error({n,mode,g,f,b},err.stack);if(++errors>2)throw err}
   }
 }
 const t=make(8,'groups',2,2,true);
 t.games[0].status=1;t.games[0].score=[2,1];
 assert.equal(table(t,'A')[0].pts,3);assert.equal(table(t,'A',false)[0].pts,0);
 assert.ok(blocked(t,t.games[2]));assert.ok(!blocked(t,t.games[1]));
 assert.ok(blocked(t,t.games.at(-1)));
 t.games[0].status=0;t.games[0].score=[0,0];
 for(const m of t.games){m.score=[2,0];m.status=2;}
 const [updated,removed]=affected(t,0,{score:[0,20]});
 assert.ok(removed.length>=3);assert.ok(removed.includes(15));assert.ok(removed.includes(14));
 assert.ok(updated.games.slice(-2).every(m=>m.status===0));
 console.log({cases,matches,resets,errors});assert.equal(errors,0);
}
