// Run with "node tests/rounds.cjs". Set PHP_BIN to the PHP CLI if it isn't on PATH.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const read=file=>fs.readFileSync(path.join(__dirname,'..','src',file+'.js'),'utf8')
const api=new Function(read('engine')+'\n'+read('shared')+';return {draw,defaults,normalizeCup,validGroups,allowedKnockouts,knockoutSize,qualifiersPerGroup,progress,sides,affected,resolve,sample,validate,table}')()
const {draw,defaults,normalizeCup,validGroups,allowedKnockouts,knockoutSize,qualifiersPerGroup,progress,sides,affected,resolve,sample,validate,table}=api
let checked=0,rejected=0,matches=0,batch=[]
function flush(){
  if(!batch.length)return
  const p=spawnSync(process.env.PHP_BIN||'php',[path.join(__dirname,'rounds.php')],{
    input:batch.map(({v})=>JSON.stringify(v)).join('\n')+'\n',
    encoding:'utf8',maxBuffer:24*1024*1024
  })
  if(p.error)throw p.error
  assert.equal(p.status,0,p.stderr)
  assert.equal(p.stderr,'')
  const rows=p.stdout.trimEnd().split('\n').map(line=>JSON.parse(line))
  assert.equal(rows.length,batch.length)
  rows.forEach((v,i)=>assert.deepEqual(v,batch[i].expected))
  checked+=rows.length
  batch=[]
}
function test(v,invalid=false){
  if(invalid){assert.throws(()=>normalizeCup(v));rejected++}
  const expected=invalid?null:normalizeCup(v)
  batch.push({v:structuredClone(v),expected})
  if(batch.length>=96)flush()
}
function make(count,mode,groups=2,size,bronze=false,fields=1){
  const v={...defaults(),count,mode,groups,bronze,fields,name:'  Süd-Cup ⚽  ',place:' Wien ',city:' Wien ',zip:'0101',published:true,
    teams:Array.from({length:count},(_,i)=>'U12 '+(i+1)),badges:Array(count).fill(-1)}
  if(size!==undefined)v.knockoutSize=size
  v.games=draw(v)
  return v
}
function finish(v){
  const busy=new Set(),occupied=new Set()
  for(const m of v.games){
    assert.ok(!occupied.has(m.slot+'-'+m.field))
    occupied.add(m.slot+'-'+m.field)
    for(const i of sides(v,m)){
      assert.ok(Number.isInteger(i)&&i>=0&&i<v.count)
      assert.ok(!busy.has(m.slot+'-'+i))
      busy.add(m.slot+'-'+i)
    }
    let a=(m.id+v.count)%3,b=(m.id+v.fields)%5
    if(a===b&&m.round)a++
    Object.assign(m,{score:[a,b],status:2,elapsed:970})
  }
  assert.equal(progress(v).phase,'Beendet')
  if(v.mode==='group')assert.equal(progress(v).winner,undefined)
  else assert.ok(Number.isInteger(progress(v).winner))
  matches+=v.games.length
  test(v)
}
const singleton=make(1,'ko')
assert.equal(singleton.games.length,0)
assert.equal(progress(singleton).winner,0)
for(let n=2;n<=32;n++)for(const bronze of [true,false]){
  for(const mode of ['ko','league'])finish(make(n,mode,2,undefined,bronze,n%16+1))
  if(n%4===0)finish(make(n,'split',2,undefined,false,n%16+1))
  for(const groups of validGroups(n)){
    const allowed=[2,4,8,16].filter(s=>s>=groups&&s<=n)
    assert.deepEqual(allowedKnockouts(n,groups),allowed)
    for(const size of allowed)for(const fields of [1,2,16]){
      const v=make(n,'groups',groups,size,bronze,fields)
      const top=size/groups,rounds=v.games.filter(m=>m.round)
      assert.equal(qualifiersPerGroup(v),top)
      assert.equal(rounds.length,size-1+Number(bronze))
      const first=rounds.filter(m=>m.round===size)
      const actual=first.flatMap(m=>[m.a,m.b])
      const expected=Array.from({length:size},(_,i)=>String.fromCharCode(65+Math.floor(i/top))+(i%top+1))
      assert.deepEqual(actual.sort(),expected.sort())
      for(const m of first)assert.notEqual(m.a[0],m.b[0])
      assert.equal(rounds.at(-1).round,2)
      if(size===2){
        assert.deepEqual([rounds.at(-1).a,rounds.at(-1).b],['A1','B1'])
        if(bronze)assert.deepEqual([rounds[0].a,rounds[0].b],['A2','B2'])
      }
      finish(v)
      if(fields!==2)continue
      const [copy,reset]=affected(v,0,{status:0,score:[0,0],elapsed:0,start:0})
      assert.ok(reset.includes(v.games.length-1))
      if(bronze)assert.ok(reset.includes(v.games.length-2))
      for(const m of first)assert.equal(reset.includes(m.id),[m.a[0],m.b[0]].includes('A'))
      assert.equal(progress(copy).winner,undefined)
      test(copy)
    }
    finish(make(n,'group',groups,undefined,false,n%16+1))
    const original=make(n,'groups',groups)
    assert.equal(knockoutSize(original),groups*2)
    assert.equal(validate({cuppilot:1,item:original}).knockoutSize,groups*2)
    assert.deepEqual(original.games,make(n,'groups',groups,groups*2).games)
    test(original)
  }
}
const demo=sample()
assert.deepEqual(demo.games.slice(-4).map(m=>[m.a,m.b]),[['A1','B2'],['B1','A2'],['L12','L13'],['W12','W13']])
test(demo)
const invalids=[{count:33},{groups:8},{knockoutSize:null},{knockoutSize:16},{knockoutSize:3},{knockoutSize:'4'},
  {knockoutSize:0},{name:' '},{name:'😀'.repeat(33)},{name:'A\0B'},{time:'23:61'},{date:'2027-02-29'},
  {zip:'123',published:true},{city:'',published:true,zip:'1234'},{fields:0},{groups:3},{sport:'Fehler'},
  {teams:['A',' a ',...demo.teams.slice(2)]},{bronze:1},{teams:['A']},{badges:[-2,...demo.badges.slice(1)]},
  {games:[]},{games:[null,...demo.games.slice(1)]}]
for(const patch of invalids)test({...demo,...patch},true)
for(const patch of [{status:3},{score:[1.5,2]},{score:[1,-1]},{score:[1000,1]},{score:['0',2]},{elapsed:null},{start:'abc'}]){
  const v=structuredClone(demo)
  Object.assign(v.games[0],patch)
  test(v,true)
}
for(const i of [10,11,12,15]){
  const v=structuredClone(demo)
  v.games[i].status=1
  test(v,true)
}
const forged=structuredClone(demo)
Object.assign(forged,{owner:'secret',admin:true,version:99,header:'private'})
Object.assign(forged.games[0],{id:92,a:'W0',b:'L0',round:2,slot:44,field:5,extra:'fake'})
assert.deepEqual(normalizeCup(forged),normalizeCup(demo))
test(forged)
const k=make(8,'ko',2,undefined,true,4)
for(const m of k.games)Object.assign(m,{score:[2,1],status:2})
k.games[1].status=0
assert.equal(resolve(k,'W4'),null)
test(k,true)
k.games[1].status=2
k.games[1].score=[2,2]
test(k,true)
k.games[1].score=[1,2]
const [edited,ids]=affected(k,1,{score:[2,1]})
assert.deepEqual(ids,[4,6,7])
test(edited)
const direct=make(8,'groups',2,2,true,2)
for(const m of direct.games)Object.assign(m,{score:[0,0],status:2})
for(const m of direct.games.slice(-2))m.score=[2,0]
assert.equal(table(direct,'A')[0].i,0)
const [changed,reset]=affected(direct,0,{score:[0,1]})
assert.deepEqual(reset,[13]) // Second place is unchanged.
test(changed)
const [changedBoth,resetBoth]=affected(direct,2,{score:[0,1]})
assert.deepEqual(resetBoth,[12,13])
test(changedBoth)
flush()
console.log({checked,matches,rejected,parity:'JS / PHP OK'})
