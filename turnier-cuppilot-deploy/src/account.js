let authIntent='mine',authName=''
function loginPrompt(intent='mine'){authIntent=intent;authName='';credentials(false)}
function accountPanel(){
  if(!user)return loginPrompt()
  show('Mein Konto','UserRound','<div class="summary"><h3>'+esc(user.name)+'</h3><p class="factorActive">'+icon('Mail',17)+'Anmeldung mit Passwort + E-Mail-Bestätigung</p></div>'+
    menu('mine','FolderOpen','Meine Turniere','Private und öffentliche Turniere verwalten')+
    menu('import','Upload','Sicherung importieren','Als privates Turnier speichern')+localOffer()+
    menu('payments','Trophy','Abos & Spenden','PayPal-Abo verwalten oder freiwillig spenden')+
    (user.admin?menu('admin','ShieldCheck','Administration','Benutzer, Turniere, Abos und Spenden verwalten'):'')+
    menu('auth-password','LockKeyhole','Passwort ändern')+
    menu('help','CircleHelp','Hilfe & Daten')+
    btn('auth-logout','UserRound','Abmelden','menurow signout'))
}
function authPage(title,ic,body,label,submit,back='',cls=''){
  show(title,ic,'<form id="authForm" method="post">'+body+
    '<button type="submit" class="btn primary">'+label+icon('ChevronRight',18)+'</button></form>'+back,'','authDialog '+cls)
  const form=$('#authForm')
  form.onsubmit=async e=>{
    e.preventDefault()
    if(busy)return
    $('#err').textContent=''
    const values=Object.fromEntries(new FormData(form))
    try{
      busy=true
      modal.setAttribute('aria-busy','true')
      form.querySelector('button[type="submit"]').disabled=true
      await submit(values)
    }catch(err){
      if(form.isConnected)error(err.message)
    }finally{
      busy=false
      modal.removeAttribute('aria-busy')
      if(form.isConnected)form.querySelector('button[type="submit"]').disabled=false
    }
  }
  form.querySelector('input:not([type="hidden"])')?.focus({preventScroll:true})
}
const passField=(label,name='password',isNew=false)=>'<label>'+label+'<input type="password" name="'+name+'" autocomplete="'+(isNew?'new':'current')+'-password" required '+(isNew?'minlength="12" placeholder="Mindestens 12 Zeichen"':'')+' maxlength="256"></label>'
const authSwitch=(text,a,label)=>'<p class="authSwitch">'+text+' '+btn(a,'',label,'link')+'</p>'
function credentials(register){
  const intro=register?'Ein Konto für alle deine Turniere. Nach der Registrierung bestätigst du deine E-Mail über den Link in der Mail.':
    (authIntent==='new'||authIntent==='ai'||authIntent==='useDemo'?'Melde dich an, um dein Turnier zu erstellen.':'Melde dich an, um deine Turniere zu verwalten.')
  authPage(register?tr('createAccount','Konto erstellen'):tr('signIn','Bei CupPilot anmelden'),'UserRound','<p>'+intro+'</p>'+
    '<label>Benutzername<input name="name" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="32" required value="'+esc(authName)+'" placeholder="z. B. Sportverein_Wien">'+(register?'<small>3–32 Zeichen. Buchstaben, Ziffern, Punkt, Bindestrich und Unterstrich.</small>':'')+'</label>'+
    (register?'<label>'+tr('email','E-Mail-Adresse')+'<input type="email" name="email" autocomplete="email" maxlength="254" required></label>'+
      '<label>'+tr('fullName','Vollständiger Name')+'<input name="fullName" autocomplete="name" maxlength="120" required></label>'+
      '<label>'+tr('streetAddress','Straße und Hausnummer')+'<input name="street" autocomplete="street-address" maxlength="160" required></label>'+
      '<div class="formgrid"><label>'+tr('postalCode','Postleitzahl')+'<input name="postalCode" autocomplete="postal-code" maxlength="20" required></label><label>'+tr('city','Ort')+'<input name="city" autocomplete="address-level2" maxlength="100" required></label></div>'+
      '<label>Land<input name="country" autocomplete="country-name" maxlength="100" required></label>':'')+
    passField(tr('password','Passwort'),'password',register)+(register?passField(tr('repeatPassword','Passwort wiederholen'),'repeat',true):''),
    register?tr('createAccount','Konto erstellen'):tr('signIn','Anmelden'),async values=>{
      const {name,password,repeat}=values
      authName=name.trim()
      if(register&&password!==repeat)throw Error('Die Passwörter stimmen nicht überein.')
      const result=await request('auth/'+(register?'register':'login'),'POST',{...values,name:authName,locale:currentLocale()})
      if(register){
        show('E-Mail bestätigen','Mail','<p>Wir haben eine Bestätigungs-E-Mail an <b>'+esc(result.email)+'</b> gesendet. Öffne den Link in der Mail, dann bist du direkt angemeldet.</p>',
          btn('auth-login','','Zur Anmeldung','btn primary'),'authDialog')
        return
      }
      user=result.user
      accountReady=true
      finishAuth()
    },register?authSwitch('Bereits registriert?','auth-login',tr('signIn','Anmelden')):authSwitch('Neu bei CupPilot?','auth-register',tr('createAccount','Konto erstellen')))
}
function finishAuth(){
  const url=authIntent==='useDemo'&&t?urlFor(t.id)+'&start=useDemo':
    authIntent==='return'&&locationParams().has('cup')?urlFor(locationParams().get('cup')):
    authIntent==='mine'?directoryPath('mine'):basePath+'?start='+encodeURIComponent(authIntent)
  modal.replaceChildren()
  location.replace(url)
}
function changePassword(){
  authIntent='account'
  authPage('Passwort ändern','LockKeyhole',
    '<p>Andere Geräte werden nach dem Speichern abgemeldet.</p>'+
    '<input type="hidden" name="name" autocomplete="username" value="'+esc(user.name)+'">'+
    passField('Aktuelles Passwort')+passField('Neues Passwort','next',true)+passField('Neues Passwort wiederholen','repeat',true),
    'Passwort speichern',async ({password,next,repeat})=>{
      if(next!==repeat)throw Error('Die neuen Passwörter stimmen nicht überein.')
      await request('auth/password','POST',{password,next})
      accountPanel()
      toast('Passwort geändert.')
    },authSwitch('','account','Zurück zum Konto'))
}
async function authAction(a){
  switch(a){
    case 'auth-open':return loginPrompt(isDetail()?'return':'mine')
    case 'auth-login':return credentials(false)
    case 'auth-register':return credentials(true)
    case 'auth-done':return finishAuth()
    case 'auth-password':return changePassword()
    case 'auth-logout':
      busy=true
      try{await request('auth/logout','POST',{});location.replace(basePath)}
      catch(err){error(err.message)}
      finally{busy=false}
  }
}
modal.addEventListener('close',()=>{
  if(!modal.open&&modal.classList.contains('authDialog'))modal.replaceChildren()
})
