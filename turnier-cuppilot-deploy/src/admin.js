let adminData,adminPlanEditor=null
async function loadAdminData(){
  const [overview,users,cups,plans,settings]=await Promise.all([
    request('admin/overview'),request('admin/users'),request('admin/cups'),request('admin/plans'),request('admin/settings')
  ])
  adminData={overview,users:users.items,cups:cups.items,plans:plans.items,settings}
}
function adminMetric(label,value){return '<div class="box adminmetric"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>'}
function adminPlanObject(){
  if(adminPlanEditor===null)return null
  if(adminPlanEditor==='')return {id:'',name:'',price:'',currency:'EUR',interval_unit:'MONTH',paypal_plan_id:'',active:false}
  return adminData.plans.find(p=>p.id===adminPlanEditor)||null
}
function adminShell(content){
  app.innerHTML=portalHeader()+'<main class="wrap adminpage"><div class="adminTop"><h1>Administration</h1><p>Benutzer, Turniere, Abos und Spenden zentral verwalten.</p></div>'+content+'</main>'
}
function renderAdminPage(){
  const o=adminData.overview
  const users=adminData.users.map(u=>'<tr><td><b>'+esc(u.name)+'</b><small>'+esc(u.full_name)+' · '+esc(u.email)+'</small></td><td>'+esc(u.role)+'</td><td>'+esc(u.email_verified?'Bestätigt':'Offen')+'</td><td>'+
    (+u.id===+user.id?'Aktuell':btn('admin-role:'+u.id,'ShieldCheck',u.role==='admin'?'Zu Benutzer':'Zu Admin','link')+btn('admin-disable:'+u.id,'LockKeyhole',u.disabled?'Aktivieren':'Sperren','link'))+'</td></tr>').join('')
  const cups=adminData.cups.map(c=>{
    const s=c.summary||{}
    return '<tr><td><b>'+esc(s.name||'—')+'</b><small>'+esc(c.owner_name)+' · '+esc(c.owner_email)+'</small></td>'+
      '<td>'+esc([s.date,s.time].filter(Boolean).join(' '))+'<small>'+esc([s.city,s.zip,s.place].filter(Boolean).join(' · ')||'—')+'</small></td>'+
      '<td>'+esc((s.count??'—')+' Teams')+'<small>'+esc(s.mode||'')+'</small></td>'+
      '<td>'+esc(c.state)+'<small>'+(c.published?'Öffentlich':'Privat')+'</small></td>'+
      '<td>'+btn('admin-publish:'+c.id,'Eye',c.published?'Privat stellen':'Veröffentlichen','link')+btn('admin-cup-delete:'+c.id,'Trash2','Löschen','link dangertext')+'</td></tr>'
  }).join('')
  const plans=adminData.plans.map(p=>'<tr><td><b>'+esc(p.name)+'</b><small>'+esc(p.price)+' '+esc(p.currency)+' / '+esc(p.interval_unit)+'</small></td><td>'+esc(p.active?'Aktiv':'Inaktiv')+'</td><td>'+btn('admin-plan:'+p.id,'PencilLine','Bearbeiten','link')+btn('admin-plan-delete:'+p.id,'Trash2','Löschen','link dangertext')+'</td></tr>').join('')
  const editing=adminPlanObject()
  const planEditor=editing?'<section class="box adminEditor"><h3>'+(editing.id?'Abo-Paket bearbeiten':'Abo-Paket erstellen')+'</h3><form id="adminPlanForm" class="formgrid">'+
    '<label>Name<input name="name" maxlength="80" value="'+esc(editing.name)+'" required></label>'+
    '<label>Preis<input name="price" inputmode="decimal" value="'+esc(editing.price)+'" required></label>'+
    '<label>Währung<input name="currency" maxlength="3" value="'+esc(editing.currency)+'" required></label>'+
    '<label>Intervall<select name="intervalUnit">'+opt('MONTH','Monatlich',editing.interval_unit)+opt('YEAR','Jährlich',editing.interval_unit)+'</select></label>'+
    '<label>PayPal-Plan-ID<input name="paypalPlanId" value="'+esc(editing.paypal_plan_id||'')+'" placeholder="P-..." required></label>'+
    '<label class="check"><input type="checkbox" name="active" '+(editing.active?'checked':'')+'>Paket aktivieren</label>'+
    '<div class="adminEditorActions"><button type="button" class="btn" data-do="admin-plan-cancel">Abbrechen</button><button type="submit" class="btn primary">Speichern</button></div></form></section>':''
  adminShell('<div class="adminmetrics">'+
    adminMetric('Benutzer',o.users)+adminMetric('Turniere',o.cups)+adminMetric('Aktive Abos',o.activeSubscriptions)+adminMetric('Spenden '+adminData.settings.donations.currency,o.donationTotal)+
    '</div><div class="hint">'+icon(o.smtpConfigured?'Mail':'CircleAlert',18)+'<span>SMTP: '+(o.smtpConfigured?'Konfiguriert':'Fehlt')+' · PayPal: '+(o.paypalConfigured?'Konfiguriert':'Fehlt')+'</span></div>'+
    '<section class="box adminSection"><div class="adminSectionHead"><h3>Benutzer</h3></div><div class="adminTable"><table><tbody>'+users+'</tbody></table></div></section>'+
    '<section class="box adminSection"><div class="adminSectionHead"><h3>Turniere (Gesamttabelle)</h3></div><div class="adminTable"><table><thead><tr><th>Turnier</th><th>Termin & Ort</th><th>Teams & Modus</th><th>Status</th><th>Aktionen</th></tr></thead><tbody>'+cups+'</tbody></table></div></section>'+
    '<section class="box adminSection"><div class="adminSectionHead"><h3>Abo-Pakete</h3><button class="btn" data-do="admin-plan-new" type="button">'+icon('Plus')+'Paket erstellen</button></div><div class="adminTable"><table><tbody>'+plans+'</tbody></table></div></section>'+
    planEditor+
    '<section class="box adminSection"><div class="adminSectionHead"><h3>Freiwillige Spenden</h3></div><form id="donationSettings" class="formgrid adminDonation">'+
      '<label class="check"><input type="checkbox" name="enabled" '+(adminData.settings.donations.enabled?'checked':'')+'>Spenden aktivieren</label>'+
      '<label>Währung<input name="currency" maxlength="3" value="'+esc(adminData.settings.donations.currency)+'" required></label>'+
      '<div class="adminEditorActions"><button type="submit" class="btn primary">Speichern</button></div></form></section>')
  $('#donationSettings').onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(e.target)
    try{await request('admin/settings','PUT',{donations:{enabled:fd.has('enabled'),currency:fd.get('currency').toUpperCase()}});toast('Spendeneinstellungen gespeichert.');await adminPanel(false)}
    catch(err){error(err.message)}
  }
  const planFormEl=$('#adminPlanForm')
  if(planFormEl) planFormEl.onsubmit=async e=>{
    e.preventDefault()
    const fd=new FormData(e.target),data=Object.fromEntries(fd);data.active=fd.has('active')
    try{
      await request('admin/plans'+(editing.id?'/'+editing.id:''),editing.id?'PUT':'POST',data)
      adminPlanEditor=null
      toast('Abo-Paket gespeichert.')
      await adminPanel(false)
    }catch(err){error(err.message)}
  }
}
async function adminPanel(navigate=true){
  if(!user?.admin)return
  page='admin';prior='mine'
  if(navigate)move(basePath+'?start=admin',true)
  adminShell('<div class="loading">Administration wird geladen …</div>')
  try{
    await loadAdminData()
    renderAdminPage()
  }catch(err){adminShell(loadError(err))}
}
async function adminUser(id,action){
  const found=adminData.users.find(u=>u.id===id)
  const data=action==='role'?{role:found.role==='admin'?'user':'admin',disabled:found.disabled}:{role:found.role,disabled:found.disabled?0:1}
  try{await request('admin/users/'+id,'PUT',data);await adminPanel(false)}catch(err){error(err.message)}
}
async function adminCup(id,remove){
  try{await request('admin/cups/'+id,remove?'DELETE':'PUT',remove?{}:{published:!adminData.cups.find(c=>c.id===id).published});await adminPanel(false)}
  catch(err){error(err.message)}
}
function planForm(id=''){
  if(!user?.admin)return
  adminPlanEditor=id
  page='admin'
  if(adminData)renderAdminPage()
}
