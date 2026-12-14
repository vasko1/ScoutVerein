const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=name=>fs.readFileSync(path.join(__dirname,'..','src',name+'.js'),'utf8')
const code=read('shared')
const {sample,draw,estimate,validate,defaults,progress,resolve}=new Function(read('engine')+'\n'+code+';return {sample,draw,estimate,validate,defaults,progress,resolve}')()
const sampleItem=sample()
const item=validate({cuppilot:1,item:sampleItem})
assert.notEqual(item.id,sampleItem.id)
assert.deepEqual(item.teams,sampleItem.teams)
assert.equal(item.games.filter(g=>g.status===1).length,2)
assert.ok(item.games.every(g=>!g.start))
assert.equal(estimate(item).p,60)
assert.equal(progress(item).done,8)
for(const field of [{groups:42},{count:33},{time:'78:90'},{badges:[]},{fields:0},{teams:['A']}])
  assert.throws(()=>validate({cuppilot:1,item:{...sampleItem,...field}}))
for(const mode of ['groups','ko','league']){
  const v={...defaults(),mode,name:'Testcup',teams:Array.from('ABCDEFGH'),badges:Array(8).fill(-1)}
  v.games=draw(v)
  v.games.forEach(g=>Object.assign(g,{status:2,score:[4,3]}))
  const restored=validate({cuppilot:1,item:v})
  assert.equal(progress(restored).winner,progress(v).winner)
  if(mode==='league')continue
  v.games.at(-1).score=[1,1]
  assert.throws(()=>validate({cuppilot:1,item:v}))
  assert.equal(resolve(v,'W'+(v.games.length-1)),null)
}
console.log('Backups, validation, prediction and tie checks passed.')
