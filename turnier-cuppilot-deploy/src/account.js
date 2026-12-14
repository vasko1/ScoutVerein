// Password and second-factor forms. Secrets exist only for the open dialog.
let authIntent='mine',authName=''
function loginPrompt(intent='mine'){
  authIntent=intent
  authName=''
  credentials(false)
}
function accountPanel(){
  if(!user)return loginPrompt()
  show('Mein Konto','UserRound','<div class="summary"><h3>'+esc(user.name)+'</h3><p class="factorActive">'+icon('ShieldCheck',17)+'Zwei-Faktor-Anmeldung aktiv</p></div>'+
    menu('mine','FolderOpen','Meine Turniere','Private und öffentliche Turniere verwalten')+
    menu('import','Upload','Sicherung importieren','Als privates Turnier speichern')+localOffer()+
    menu('payments','Trophy','Abos & Spenden','PayPal-Abo verwalten oder freiwillig spenden')+
    (user.admin?menu('admin','ShieldCheck','Administration','Benutzer, Turniere, Abos und Spenden verwalten'):'')+
    menu('auth-password','LockKeyhole','Passwort ändern')+
    menu('auth-replace','ShieldCheck','Authenticator neu einrichten','Neues Gerät verbinden und Ersatzcodes erneuern')+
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
      if(form.isConnected){
        error(err.message)
        if(form.elements.code){form.elements.code.value='';form.elements.code.focus()}
      }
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
  const intro=register?'Ein Konto für alle deine Turniere. Halte eine Authenticator-App auf deinem Smartphone bereit.':
    (authIntent==='new'||authIntent==='ai'||authIntent==='useDemo'?'Melde dich an, um dein Turnier zu erstellen.':'Melde dich an, um deine Turniere zu verwalten.')
  authPage(register?tr('createAccount','Konto erstellen'):tr('signIn','Bei CupPilot anmelden'),'UserRound','<p>'+intro+'</p>'+
    '<label>Benutzername<input name="name" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="32" required value="'+esc(authName)+'" placeholder="z. B. Sportverein_Wien">'+(register?'<small>3–32 Zeichen. Buchstaben, Ziffern, Punkt, Bindestrich und Unterstrich.</small>':'')+'</label>'+
    (register?'<label>'+tr('email','E-Mail-Adresse')+'<input type="email" name="email" autocomplete="email" maxlength="254" required></label>'+
      '<label>'+tr('fullName','Vollständiger Name')+'<input name="fullName" autocomplete="name" maxlength="120" required></label>'+
      '<label>'+tr('streetAddress','Straße und Hausnummer')+'<input name="street" autocomplete="street-address" maxlength="160" required></label>'+
      '<div class="formgrid"><label>'+tr('postalCode','Postleitzahl')+'<input name="postalCode" autocomplete="postal-code" maxlength="20" required></label><label>'+tr('city','Ort')+'<input name="city" autocomplete="address-level2" maxlength="100" required></label></div>'+
      '<label>Land<input name="country" autocomplete="country-name" maxlength="100" required></label>':'')+
    passField(tr('password','Passwort'),'password',register)+(register?passField(tr('repeatPassword','Passwort wiederholen'),'repeat',true):'')+
    '<div class="authHint">'+icon('ShieldCheck',19)+(register?'Im nächsten Schritt richtest du den zweiten Faktor ein.':'Nach dem Passwort brauchst du einen App- oder Ersatzcode.')+'</div>',
    register?'Authenticator einrichten':tr('continue','Weiter'),async values=>{
      const {name,password,repeat}=values
      authName=name.trim()
      if(register&&password!==repeat)throw Error('Die Passwörter stimmen nicht überein.')
      const result=await request('auth/'+(register?'register':'login'),'POST',{...values,name:authName,locale:currentLocale()})
      verifyPanel(result,register?'register':'login')
    },    register?authSwitch('Bereits registriert?','auth-login',tr('signIn','Anmelden')):authSwitch('Neu bei CupPilot?','auth-register',tr('createAccount','Konto erstellen')))
}
function verifyPanel(result,kind,backup=false){
  const setup=!!result.setup
  let body=''
  if(setup){
    let qr=''
    try{
      const code=qrcode(0,'M')
      code.addData(result.uri)
      code.make()
      qr='<img class="factorQR" alt="QR-Code zum Einrichten der Authenticator-App" src="'+code.createDataURL(5,20)+'">'
    }catch{}
    body='<p>Scanne den QR-Code mit deiner Authenticator-App. Gib anschließend den aktuellen sechsstelligen Code ein.</p>'+
      qr+'<details class="secretBox" '+(qr?'':'open')+'><summary>Schlüssel von Hand eingeben</summary><code>'+esc(result.setup)+'</code></details>'
  }else{
    body='<p>'+(backup?'Gib einen unbenutzten Ersatzcode für dein Konto ein. Jeder Code funktioniert einmal.':'Öffne deine Authenticator-App und gib den aktuellen Code für CupPilot ein.')+'</p>'
  }
  body+='<label>'+(backup?'Ersatzcode':'App-Code')+'<input name="code" type="text" autocomplete="one-time-code" spellcheck="false" required '+
    (backup?'class="backupEntry" maxlength="28" placeholder="XXXXX-XXXXX-XXXXX-XXXXX"':'inputmode="numeric" pattern="[0-9 ]{6,7}" class="otpEntry" maxlength="7" placeholder="000000"')+'></label>'
  const back=setup?authSwitch('',kind==='register'?'auth-register':'account','Zurück'):
    authSwitch('',backup?'auth-code':'auth-backup',backup?'App-Code nutzen':'Stattdessen Ersatzcode nutzen')+authSwitch('','auth-login','Zurück zur Anmeldung')
  authPage(setup?'Authenticator verbinden':'Anmeldung bestätigen','ShieldCheck',body,setup?'Code bestätigen':'Anmelden',async ({code})=>{
    const verified=await request('auth/verify','POST',{code})
    if(verified.emailPending){
      user=null;accountReady=false
      return backupPanel(verified.codes,verified.email)
    }
    user=verified.user
    accountReady=true
    if(verified.codes)return backupPanel(verified.codes)
    if(verified.recovered){
      show('Mit Ersatzcode angemeldet','ShieldCheck','<p>Dieser Code ist jetzt verbraucht. Falls du dein Gerät verloren hast, kannst du den Authenticator sofort neu einrichten.</p>',
        btn('auth-done','','Weiter','link')+btn('auth-replace','ShieldCheck','Neu einrichten','btn primary'),'authDialog keepCodes')
      return
    }
    finishAuth()
  },back)
}
function backupPanel(codes,email=''){
  show('Ersatzcodes sichern','ShieldCheck',(email?'<div class="hint">'+icon('Mail',19)+'<span>Bestätigungs-E-Mail wurde an <b>'+esc(email)+'</b> gesendet. Klicke auf den Link, bevor du dich anmeldest.</span></div>':'')+
    '<p>Dein zweiter Faktor ist aktiv. Mit deinem Passwort und einem dieser Codes kannst du dich auch ohne Smartphone anmelden.</p>'+
    '<div class="codeGrid">'+codes.map(code=>'<code>'+esc(code)+'</code>').join('')+'</div>'+
    '<p>Jeder Code gilt einmal. Speichere die Liste jetzt an einem sicheren Ort. Sie wird nur hier angezeigt.</p>',
    btn('auth-save','Download','Herunterladen')+btn(email?'auth-login':'auth-done','Check',email?'Zur Anmeldung':'Gesichert','btn primary'),'authDialog keepCodes wide')
}
function finishAuth(){
  const url=authIntent==='useDemo'&&t?urlFor(t.id)+'&start=useDemo':
    authIntent==='return'&&locationParams().has('cup')?urlFor(locationParams().get('cup')):
    authIntent==='mine'?directoryPath('mine'):basePath+'?start='+encodeURIComponent(authIntent)
  modal.replaceChildren()
  location.replace(url)
}
function changeSecurity(replacing){
  authIntent='account'
  authPage(replacing?'Authenticator wechseln':'Passwort ändern',replacing?'ShieldCheck':'LockKeyhole',
    '<p>'+(replacing?'Nach der Bestätigung sind der bisherige App-Schlüssel und alle alten Ersatzcodes ungültig. Melde dich dafür bei Bedarf erneut an.':'Andere Geräte werden nach dem Speichern abgemeldet.')+'</p>'+
    '<input type="hidden" name="name" autocomplete="username" value="'+esc(user.name)+'">'+
    passField('Aktuelles Passwort')+(replacing?'':passField('Neues Passwort','next',true)+passField('Neues Passwort wiederholen','repeat',true)),
    replacing?'Neue App verbinden':'Passwort speichern',async ({password,next,repeat})=>{
      if(!replacing&&next!==repeat)throw Error('Die neuen Passwörter stimmen nicht überein.')
      const result=await request(replacing?'auth/replace':'auth/password','POST',{password,next})
      if(replacing)return verifyPanel(result,'replace')
      accountPanel()
      toast('Passwort geändert.')
    },authSwitch('','account','Zurück zum Konto'))
}
async function authAction(a){
  switch(a){
    case 'auth-open':return loginPrompt(isDetail()?'return':'mine')
    case 'auth-login':return credentials(false)
    case 'auth-register':return credentials(true)
    case 'auth-backup':return verifyPanel({},'login',true)
    case 'auth-code':return verifyPanel({},'login')
    case 'auth-done':return finishAuth()
    case 'auth-replace':return changeSecurity(true)
    case 'auth-password':return changeSecurity(false)
    case 'auth-save':{
      const codes=$$('.codeGrid code').map(el=>el.textContent)
      const blob=new Blob(['CupPilot · Ersatzcodes für '+(user?.name||authName)+'\n\n'+codes.join('\n')+'\n\nJeder Code gilt einmal. Getrennt vom Passwort aufbewahren.'],{type:'text/plain;charset=utf-8'})
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download='CupPilot-Ersatzcodes.txt'
      document.body.append(link);link.click();link.remove()
      setTimeout(()=>URL.revokeObjectURL(link.href),10000)
      return
    }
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
