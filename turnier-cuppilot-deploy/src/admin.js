let adminData
async function adminPanel(){
  if(!user?.admin)return
  show(tr('admin','Administration'),'ShieldCheck','<p class="loading">Laden …</p>')
  try{
    const [overview,users,cups,plans,settings]=await Promise.all([
      request('admin/overview'),request('admin/users'),request('admin/cups'),request('admin/plans'),request('admin/settings')
    ])
    adminData={overview,users:users.items,cups:cups.items,plans:plans.items,settings}
    renderAdmin()
  }catch(err){error(err.message)}
}
function adminMetric(label,value){return '<div class="box adminmetric"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>'}
function renderAdmin(){
  const o=adminData.overview
  const users=adminData.users.map(u=>'<tr><td><b>'+esc(u.name)+'</b><small>'+esc(u.full_name)+' · '+esc(u.email)+'</small></td><td>'+esc(u.role)+'</td><td>'+esc(u.email_verified?'Bestätigt':'Offen')+'</td><td>'+
    (u.id===user.id?'Aktuell':btn('admin-role:'+u.id,'ShieldCheck',u.role==='admin'?'Zu Benutzer':'Zu Admin','link')+btn('admin-disable:'+u.id,'LockKeyhole',u.disabled?'Aktivieren':'Sperren','link'))+'</td></tr>').join('')
  const cups=adminData.cups.map(c=>'<tr><td><b>'+esc(c.summary.name)+'</b><small>'+esc(c.owner_name)+'</small></td><td>'+esc(c.state)+'</td><td>'+btn('admin-publish:'+c.id,'Eye',c.published?'Privat stellen':'Veröffentlichen','link')+btn('admin-cup-delete:'+c.id,'Trash2','Löschen','link dangertext')+'</td></tr>').join('')
  const plans=adminData.plans.map(p=>'<tr><td><b>'+esc(p.name)+'</b><small>'+esc(p.price)+' '+esc(p.currency)+' / '+esc(p.interval_unit)+'</small></td><td>'+esc(p.active?'Aktiv':'Inaktiv')+'</td><td>'+btn('admin-plan:'+p.id,'PencilLine','Bearbeiten','link')+btn('admin-plan-delete:'+p.id,'Trash2','Löschen','link dangertext')+'</td></tr>').join('')
  show('Administration','ShieldCheck','<div class="adminmetrics">'+
    adminMetric('Benutzer',o.users)+adminMetric('Turniere',o.cups)+adminMetric('Aktive Abos',o.activeSubscriptions)+adminMetric('Spenden '+adminData.settings.donations.currency,o.donationTotal)+
    '</div><div class="hint">'+icon(o.smtpConfigured?'Mail':'CircleAlert',18)+'<span>SMTP: '+(o.smtpConfigured?'Konfiguriert':'Fehlt')+' · PayPal: '+(o.paypalConfigured?'Konfiguriert':'Fehlt')+'</span></div>'+
    '<details open><summary>Benutzer</summary><div class="adminTable"><table><tbody>'+users+'</tbody></table></div></details>'+
    '<details><summary>Turniere</summary><div class="adminTable"><table><tbody>'+cups+'</tbody></table></div></details>'+
    '<details><summary>Abo-Pakete</summary><button class="btn" data-do="admin-plan-new" type="button">'+icon('Plus')+'Paket erstellen</button><div class="adminTable"><table><tbody>'+plans+'</tbody></table></div></details>'+
    '<details><summary>Freiwillige Spenden</summary><form id="donationSettings" class="formgrid">'+
      '<label class="check"><input type="checkbox" name="enabled" '+(adminData.settings.donations.enabled?'checked':'')+'>Spenden aktivieren</label>'+
      '<label>Währung<input name="currency" maxlength="3" value="'+esc(adminData.settings.donations.currency)+'" required></label>'+
      '<button type="submit" class="btn primary">Speichern</button></form></details>','', 'wide adminDialog')
  $('#donationSettings').onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(e.target)
    try{await request('admin/settings','PUT',{donations:{enabled:fd.has('enabled'),currency:fd.get('currency').toUpperCase()}});toast('Spendeneinstellungen gespeichert.');await adminPanel()}
    catch(err){error(err.message)}
  }
}
async function adminUser(id,action){
  const found=adminData.users.find(u=>u.id===id)
  const data=action==='role'?{role:found.role==='admin'?'user':'admin',disabled:found.disabled}:{role:found.role,disabled:found.disabled?0:1}
  try{await request('admin/users/'+id,'PUT',data);await adminPanel()}catch(err){error(err.message)}
}
async function adminCup(id,remove){
  try{await request('admin/cups/'+id,remove?'DELETE':'PUT',remove?{ }:{published:!adminData.cups.find(c=>c.id===id).published});await adminPanel()}
  catch(err){error(err.message)}
}
function planForm(id=''){
  const p=adminData.plans.find(x=>x.id===id)||{name:'',price:'',currency:'EUR',interval_unit:'MONTH',paypalPlanId:'',active:false}
  show(id?'Abo-Paket bearbeiten':'Abo-Paket erstellen','Trophy',
    '<form id="planForm"><div class="formgrid">'+
    '<label>Name<input name="name" maxlength="80" value="'+esc(p.name)+'" required></label>'+
    '<label>Preis<input name="price" inputmode="decimal" value="'+esc(p.price)+'" required></label>'+
    '<label>Währung<input name="currency" maxlength="3" value="'+esc(p.currency)+'" required></label>'+
    '<label>Intervall<select name="intervalUnit">'+opt('MONTH','Monatlich',p.interval_unit)+opt('YEAR','Jährlich',p.interval_unit)+'</select></label>'+
    '<label>PayPal-Plan-ID<input name="paypalPlanId" value="'+esc(p.paypalPlanId||'')+'" placeholder="P-..." required></label>'+
    '<label class="check"><input type="checkbox" name="active" '+(p.active?'checked':'')+'>Paket aktivieren</label></div>'+
    '<button type="submit" class="btn primary">Speichern</button></form>','', 'wide adminDialog')
  $('#planForm').onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(e.target),data=Object.fromEntries(fd);data.active=fd.has('active')
    try{await request('admin/plans'+(id?'/'+id:''),id?'PUT':'POST',data);toast('Abo-Paket gespeichert.');await adminPanel()}
    catch(err){error(err.message)}
  }
}
