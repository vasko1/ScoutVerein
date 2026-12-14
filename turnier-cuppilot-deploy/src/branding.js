// Uploaded media must point to this installation. Data URLs are only valid in a saved spectator file.
function brandPath(value){
  return typeof value==='string' && /^index\.php\?media=[a-f0-9]{32}$/.test(value) ? value : ''
}
function brandSource(value){
  if(!frozen)return brandPath(value)
  return typeof value==='string'&&value.length<2700000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:''
}
function brandLink(value){
  if(typeof value!=='string'||value.length>500||!/^https:\/\/[^/]/i.test(value)||/[\s\x00-\x1f\x7f\\]/.test(value))return ''
  try{
    const url=new URL(value)
    return url.protocol==='https:'&&url.hostname&&!url.username&&!url.password&&url.href.length<=500?url.href:''
  }catch{return ''}
}
function demoBranding(i){
  const names=i===0?['Stadionhelden','Donaufrisch','Sportwerk 11']:i===1?['Pass & Tor','Hallenküche']:[]
  return {header:'',sponsors:names.map(name=>({name,url:'',logo:''}))}
}
function headerStyle(item){
  const src=brandSource(item?.header)
  return src?' data-brand-cover style="--brand-cover:url(&quot;'+esc(src)+'&quot;)"':''
}
function sponsorPanel(){
  if(!Array.isArray(t?.sponsors))return ''
  const entries=t.sponsors.slice(0,12).map((s,i)=>{
    const name=typeof s?.name==='string'?s.name.trim():''
    if(!name)return ''
    const logo=brandSource(s.logo),url=brandLink(s.url)
    const visual=logo?'<img alt="" src="'+esc(logo)+'">':demo?'<i>'+icon(['Zap','Flame','Goal'][i%3],21)+'</i>':''
    const body=visual+'<strong>'+esc(name)+'</strong>'
    return url?'<a class="brandPartner" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer sponsored">'+body+icon('Link2',15)+'</a>':'<span class="brandPartner">'+body+'</span>'
  }).join('')
  return entries?'<section class="box brandStrip" aria-label="Sponsoren"><h2>Sponsoren</h2><div>'+entries+'</div></section>':''
}
function brandDataURL(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=()=>reject(Error('Bild konnte nicht gelesen werden.'))
    reader.onload=()=>resolve(reader.result)
    reader.readAsDataURL(blob)
  })
}
// Make spectator files portable, without copying private media paths or contacting outside hosts.
async function embedBranding(item){
  let complete=true,signal
  async function embed(path){
    if(!path)return ''
    try{
      if(!brandPath(path))throw Error()
      signal??=AbortSignal.timeout(20000)
      const response=await fetch(path,{credentials:'same-origin',redirect:'error',signal})
      if(!response.ok)throw Error()
      const img=await response.blob()
      if(img.size>=2000000||!/^image\/(?:jpeg|png|webp)$/.test(img.type))throw Error()
      return await brandDataURL(img)
    }catch{complete=false;return ''}
  }
  item.header=await embed(item.header)
  for(const s of item.sponsors||[])s.logo=await embed(s.logo)
  return complete
}
async function resizeBrandImage(file,kind){
  if(!file.size||file.size>16*1024*1024)throw Error('Bitte wähle ein Bild mit höchstens 16 MB.')
  const head=new Uint8Array(await file.slice(0,12).arrayBuffer())
  const starts=(at,bytes)=>bytes.every((v,i)=>head[at+i]===v)
  if(!starts(0,[255,216,255])&&!starts(0,[137,80,78,71,13,10,26,10])&&
    !(starts(0,[82,73,70,70])&&starts(8,[87,69,66,80])))throw Error('Bitte wähle ein JPG-, PNG- oder WebP-Bild.')
  const src=URL.createObjectURL(file)
  try{
    const image=new Image()
    image.src=src
    await image.decode()
    const {naturalWidth:w,naturalHeight:h}=image
    if(!w||!h||w*h>60000000)throw Error()
    const cover=kind==='header',scale=Math.min(1,(cover?1920:520)/w,(cover?1080:260)/h)
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
    const ctx=canvas.getContext('2d')
    if(cover){ctx.fillStyle='#14152c';ctx.fillRect(0,0,canvas.width,canvas.height)}
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    const encode=q=>new Promise(resolve=>canvas.toBlob(resolve,cover?'image/jpeg':'image/png',q))
    let out=await encode(.89)
    if(cover&&out?.size>=2000000)out=await encode(.72)
    if(!out?.size||out.size>=2000000)throw Error()
    return out
  }catch{throw Error('Das Bild konnte nicht verarbeitet werden. Versuche ein kleineres JPG-, PNG- oder WebP-Bild.')}
  finally{URL.revokeObjectURL(src)}
}
function brandPicker(kind){
  const cover=kind==='header'
  return '<div class="brandAsset '+(cover?'brandHeader':'brandLogo')+'" data-kind="'+kind+'">'+
    (cover?'<div class="hero brandPreview"><strong>'+esc(t.name)+'</strong></div>':'<div class="brandLogoView"></div>')+
    '<div class="brandTools"><input hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="'+(cover?'Titelbild':'Logo')+'">'+
    btn('brand-pick','Upload',cover?'Bild wählen':'Logo wählen',cover?'btn':'link')+
    btn('brand-clear',cover?'RotateCcw':'X',cover?'Standardbild':'Entfernen','link','hidden')+'</div>'+
    '<small role="status" class="brandStatus"></small></div>'
}
function setBrandAsset(box,path,blob,preview){
  const src=preview||brandPath(path)
  box.asset={path:brandPath(path),blob}
  box.querySelector('[data-do="brand-clear"]').hidden=!src
  if(box.dataset.kind==='header'){
    const view=box.querySelector('.brandPreview')
    view.toggleAttribute('data-brand-cover',!!src)
    if(src)view.style.setProperty('--brand-cover','url("'+src+'")')
    else view.style.removeProperty('--brand-cover')
  }else{
    box.querySelector('.brandLogoView').innerHTML=src?'<img alt="Logo-Vorschau" src="'+esc(src)+'">':icon('Handshake',29)
  }
  box.querySelector('.brandStatus').textContent=''
}
function syncBrandCount(){
  const n=$$('#brandRows .brandRow').length
  $('#brandCount').textContent=n+' / 12'
  $('[data-do="brand-add"]').disabled=n>=12
}
function addBrandRow(s={}){
  const list=$('#brandRows')
  if(list.children.length>=12)return
  list.insertAdjacentHTML('beforeend','<div class="brandRow">'+brandPicker('logo')+
    '<div class="brandFields"><label>Name<input class="brandName" maxlength="64" required value="'+esc(s.name)+'" placeholder="Name des Sponsors"></label>'+
    '<label>Webseite (optional)<input class="brandUrl" type="url" maxlength="500" value="'+esc(s.url)+'" placeholder="https://…" spellcheck="false" autocomplete="off"></label></div>'+
    ib('brand-remove','Trash2','Sponsor entfernen','plain round')+'</div>')
  const row=list.lastElementChild
  setBrandAsset(row.querySelector('.brandAsset'),s.logo)
  syncBrandCount()
  return row
}
async function loadBrandFile(input){
  const file=input.files[0]
  if(!file)return
  input.value=''
  const box=input.closest('.brandAsset'),status=box.querySelector('.brandStatus')
  box.dataset.loading='1'
  status.textContent='Bild wird vorbereitet …'
  box.querySelectorAll('button').forEach(b=>b.disabled=true)
  try{
    const blob=await resizeBrandImage(file,box.dataset.kind)
    setBrandAsset(box,'',blob,await brandDataURL(blob))
  }catch(err){status.textContent=err.message}
  finally{
    delete box.dataset.loading
    box.querySelectorAll('button').forEach(b=>b.disabled=false)
  }
}
function brandingPanel(){
  if(!owned||!t)return
  show('Titelbild und Sponsoren','PanelTop','<div id="brandEdit"><h3>Titelbild</h3>'+
    '<p>Wähle ein breites Bild. Der mittlere Ausschnitt erscheint hinter dem Turniernamen.</p>'+
    brandPicker('header')+'<div class="brandLead"><h3>Sponsoren</h3><span class="count" id="brandCount"></span></div>'+
    '<p>Logo und Link sind optional. Die Sponsoren erscheinen unter dem Titelbild.</p>'+
    '<div id="brandRows"></div>'+btn('brand-add','Plus','Sponsor hinzufügen','btn')+
    '<p class="brandNote">JPG, PNG oder WebP bis 16 MB. Bilder werden erst beim Speichern hochgeladen.</p></div>',
    btn('settings','','Abbrechen','link')+'<span class="fill"></span>'+btn('brand-save','Check','Speichern','btn primary'),'wide brandingDialog')
  const panel=$('#brandEdit')
  panel.cup=t
  setBrandAsset(panel.querySelector('.brandHeader'),t.header)
  for(const s of t.sponsors||[])addBrandRow(s)
  syncBrandCount()
  panel.addEventListener('change',e=>{if(e.target.type==='file')loadBrandFile(e.target)})
  panel.addEventListener('input',e=>e.target.setCustomValidity(''))
}
async function saveBranding(panel){
  if(panel.cup!==t||busy)return
  $('#err').textContent=''
  if(panel.querySelector('[data-loading]'))return error('Warte kurz, bis die Bildvorschau fertig ist.')
  const sponsors=[],rows=$$('#brandRows .brandRow')
  for(const row of rows){
    const first=row.querySelector('.brandName'),second=row.querySelector('.brandUrl')
    const name=first.value.trim(),url=brandLink(second.value.trim())
    first.setCustomValidity(name?'':'Bitte gib den Namen des Sponsors ein.')
    second.setCustomValidity(!second.value.trim()||url?'':'Bitte gib eine gültige Adresse mit https:// ein.')
    if(!first.reportValidity()||!second.reportValidity())return
    sponsors.push({name,url,logo:''})
  }
  const current=()=>panel.isConnected&&panel.cup===t&&owned&&modal.open
  async function upload(box){
    const asset=box.asset
    if(asset.blob){
      if(!current())throw Error()
      const path=brandPath(await uploadBrandAsset(asset.blob,box.dataset.kind))
      if(!path)throw Error('Das Bild konnte nicht gespeichert werden. Versuche es erneut.')
      asset.path=path
      asset.blob=null
    }
    return asset.path
  }
  let header
  busy=true
  panel.inert=true
  modal.setAttribute('aria-busy','true')
  try{
    header=await upload(panel.querySelector('.brandHeader'))
    for(let i=0;i<rows.length;i++)sponsors[i].logo=await upload(rows[i].querySelector('.brandLogo'))
  }catch(err){
    if(current())error(err.message||'Die Bilder konnten nicht hochgeladen werden.')
    return
  }finally{
    busy=false
    panel.inert=false
    modal.removeAttribute('aria-busy')
  }
  if(current())await updateItem({...t,header,sponsors},'Titelbild und Sponsoren gespeichert.')
}
async function brandingAction(a,key,node){
  if(!owned||busy||!a.startsWith('brand-'))return
  if(a==='brand-open')return brandingPanel()
  const panel=$('#brandEdit')
  if(!panel||panel.cup!==t)return
  switch(a){
    case 'brand-add':{
      const row=addBrandRow()
      if(row){row.querySelector('.brandName').focus({preventScroll:true});row.scrollIntoView({block:'nearest'})}
      break
    }
    case 'brand-remove':node.closest('.brandRow').remove();syncBrandCount();break
    case 'brand-pick':node.closest('.brandAsset').querySelector('input[type=file]').click();break
    case 'brand-clear':setBrandAsset(node.closest('.brandAsset'),'');break
    case 'brand-save':await saveBranding(panel);break
  }
}
// Only restore embedded images. Never request arbitrary URLs from an imported file.
async function restoreBranding(item,original){
  const readImage=(value,kind)=>{
    if(!value)return null
    if(typeof value!=='string'||value.length>2700000||!/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('Ungültiges Bild in der Sicherung.')
    const bytes=Uint8Array.from(atob(value.slice(value.indexOf(',')+1)),c=>c.charCodeAt(0))
    return new Blob([bytes],{type:kind==='header'?'image/jpeg':'image/png'})
  }
  const rows=original.sponsors??[]
  if(!Array.isArray(rows)||rows.length>12)throw Error('Ungültige Sponsorenliste.')
  item.sponsors=rows.map(s=>{
    const url=brandLink(s?.url)
    if(typeof s?.name!=='string'||s.name.length>64||!s.name.trim()||s.url&&!url)throw Error('Ungültige Sponsorenliste.')
    return {name:s.name,url,logo:''}
  })
  const header=readImage(original.header,'header')
  const logos=rows.map(s=>readImage(s.logo,'logo'))
  item.header=header?await uploadBrandAsset(header,'header'):''
  for(const [i,logo] of logos.entries())if(logo)item.sponsors[i].logo=await uploadBrandAsset(logo,'logo')
}
