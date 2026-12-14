async function paymentsPanel(){
  show('Abos & Spenden','Trophy','<p class="loading">Laden …</p>')
  try{
    const data=await request('payments/catalog')
    const plans=data.plans.map(p=>'<article class="box paymentplan"><h3>'+esc(p.name)+'</h3><strong>'+esc(p.price)+' '+esc(p.currency)+'</strong><span>'+esc(p.interval_unit==='YEAR'?tr('yearly','jährlich'):tr('monthly','monatlich'))+'</span>'+
      (user?btn('subscribe:'+p.id,'Trophy',tr('paypalCheckout','Mit PayPal abonnieren'),'btn primary'):btn('auth-open','UserRound',tr('signIn','Anmelden'),'btn'))+'</article>').join('')
    const donation=data.donations?.enabled?'<form id="donationForm" class="box donationform"><h3>'+tr('donate','Freiwillig spenden')+'</h3>'+
      '<label>'+tr('amount','Betrag')+'<input name="amount" type="number" min="1" max="10000" step="0.01" value="5" required></label>'+
      '<label>'+tr('currency','Währung')+'<input value="'+esc(data.donations.currency)+'" disabled></label><button class="btn primary" type="submit">'+tr('paypalCheckout','Mit PayPal spenden')+'</button></form>':''
    show('Abos & Spenden','Trophy','<p>Abos werden sicher über PayPal abgeschlossen. Eine Spende ist immer freiwillig.</p><div class="paymentplans">'+plans+'</div>'+donation,'','wide paymentsDialog')
    if($('#donationForm'))$('#donationForm').onsubmit=async e=>{
      e.preventDefault()
      try{const result=await request('payments/donation','POST',{amount:e.target.amount.value,currency:data.donations.currency});location.assign(result.approveUrl)}
      catch(err){error(err.message)}
    }
  }catch(err){error(err.message)}
}
async function subscribe(planId){
  try{const result=await request('payments/subscription','POST',{planId});location.assign(result.approveUrl)}
  catch(err){error(err.message)}
}
