<?php
declare(strict_types=1);

function subscriptionPlans(CupStore $db,bool $activeOnly=true,bool $includeProvider=false): array {
    $rows=$db->rows('SELECT id,name,price,currency,interval_unit,paypal_plan_id,active,created_at FROM subscription_plans'.($activeOnly?' WHERE active=1':'').' ORDER BY created_at DESC');
    return array_map(function(array $row) use ($includeProvider){
        $row['active']=(bool)$row['active'];
        if ($includeProvider) $row['paypalPlanId']=$row['paypal_plan_id'];
        unset($row['paypal_plan_id']);return $row;
    },$rows);
}
function planOperation(CupStore $db,string $route,string $method,array $data): array {
    $id=$route===''?null:(preg_match('~^[A-F0-9]{16}$~iD',$route)?strtolower($route):null);
    if ($method==='DELETE') {
        if (!$id||!$db->run('DELETE FROM subscription_plans WHERE id=?',[$id])) reject('Abo-Paket nicht gefunden.',404);
        return ['ok'=>true];
    }
    if (!in_array($method,['POST','PUT'],true)||($method==='PUT'&&!$id)) reject('Ungültige Abo-Anfrage.',422);
    $name=trim(inputText($data['name']??null));
    $price=inputText($data['price']??null);
    $currency=strtoupper(inputText($data['currency']??'EUR'));
    $unit=strtoupper(inputText($data['intervalUnit']??'MONTH'));
    $paypalId=inputText($data['paypalPlanId']??null);
    $active=(int)!empty($data['active']);
    if ($name===''||strlen($name)>80||!preg_match('/^(?:\d+)(?:\.\d{1,2})?$/D',$price)||(float)$price<=0
        ||!preg_match('/^[A-Z]{3}$/D',$currency)||!in_array($unit,['MONTH','YEAR'],true)||strlen($paypalId)>128)
        reject('Bitte prüfe Name, Preis, Währung, Intervall und PayPal-Plan-ID.',422);
    if ($method==='POST') {
        $id=bin2hex(random_bytes(8));
        $db->run('INSERT INTO subscription_plans(id,name,price,currency,interval_unit,paypal_plan_id,active,created_at) VALUES(?,?,?,?,?,?,?,?)',
            [$id,$name,$price,$currency,$unit,$paypalId,$active,time()]);
    } else {
        if (!$db->run('UPDATE subscription_plans SET name=?,price=?,currency=?,interval_unit=?,paypal_plan_id=?,active=? WHERE id=?',
            [$name,$price,$currency,$unit,$paypalId,$active,$id])) reject('Abo-Paket nicht gefunden.',404);
    }
    return ['id'=>$id,'name'=>$name,'price'=>$price,'currency'=>$currency,'intervalUnit'=>$unit,'active'=>(bool)$active];
}
function paypalToken(): string {
    if (!paypalConfigured()||!function_exists('curl_init')) reject('PayPal ist auf diesem Server noch nicht eingerichtet.',503);
    $ch=curl_init(paypalBaseUrl().'/v1/oauth2/token');
    curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>'grant_type=client_credentials',
        CURLOPT_USERPWD=>appEnv('CUPPILOT_PAYPAL_CLIENT_ID').':'.appEnv('CUPPILOT_PAYPAL_SECRET'),
        CURLOPT_HTTPHEADER=>['Accept: application/json','Accept-Language: en_US'],
        CURLOPT_TIMEOUT=>20,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS]);
    $raw=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);$error=curl_error($ch);curl_close($ch);
    if ($raw===false||$status!==200) {error_log('PayPal token '.substr($error,0,120));reject('PayPal ist derzeit nicht erreichbar.',503);}
    $json=json_decode($raw,true,16,JSON_THROW_ON_ERROR);
    if (!is_string($json['access_token']??null)) reject('PayPal ist derzeit nicht erreichbar.',503);
    return $json['access_token'];
}
function paypalRequest(string $method,string $path,array $body=[],bool $authenticated=true): array {
    $token=$authenticated?paypalToken():'';
    $ch=curl_init(paypalBaseUrl().$path);
    $headers=['Accept: application/json','Content-Type: application/json'];
    if ($token!=='') $headers[]='Authorization: Bearer '.$token;
    curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_HTTPHEADER=>$headers,
        CURLOPT_TIMEOUT=>25,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS]);
    if ($body) curl_setopt($ch,CURLOPT_POSTFIELDS,encoded($body));
    $raw=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);$error=curl_error($ch);curl_close($ch);
    if ($raw===false||$status<200||$status>=300) {
        error_log('PayPal request '.$status.' '.substr((string)$raw,0,300).' '.substr($error,0,120));
        reject('PayPal konnte die Anfrage nicht verarbeiten.',502);
    }
    return json_decode($raw,true,32,JSON_THROW_ON_ERROR);
}
function paypalLink(array $response): string {
    foreach ($response['links']??[] as $link) if (($link['rel']??'')==='approve'&&filter_var($link['href']??null,FILTER_VALIDATE_URL)) return $link['href'];
    reject('PayPal hat keinen Freigabelink geliefert.',502);
}
function paymentCatalog(CupStore $db,?array $user): array {
    $subscription=null;
    if ($user) $subscription=$db->one('SELECT plan_id,provider_id,status,started_at,updated_at FROM user_subscriptions WHERE user_id=? ORDER BY updated_at DESC LIMIT 1',[$user['id']]);
    return ['plans'=>subscriptionPlans($db,true),'donations'=>settingValue($db,'donations',['enabled'=>false,'currency'=>'EUR']),
        'subscription'=>$subscription,'paypalConfigured'=>paypalConfigured()];
}
function createDonation(CupStore $db,?array $user,array $data): array {
    $settings=settingValue($db,'donations',['enabled'=>false,'currency'=>'EUR']);
    $amount=inputText($data['amount']??null);$currency=strtoupper(inputText($data['currency']??($settings['currency']??'EUR')));
    if (empty($settings['enabled'])||!preg_match('/^(?:\d+)(?:\.\d{1,2})?$/D',$amount)||(float)$amount<1||(float)$amount>10000||$currency!==($settings['currency']??'EUR'))
        reject('Ungültiger Spendenbetrag.',422);
    $id=bin2hex(random_bytes(16));
    $response=paypalRequest('POST','/v2/checkout/orders',[
        'intent'=>'CAPTURE','purchase_units'=>[['reference_id'=>$id,'amount'=>['currency_code'=>$currency,'value'=>$amount],
            'description'=>'Freiwillige Spende für CupPilot']],
        'payment_source'=>['paypal'=>['experience_context'=>['user_action'=>'PAY_NOW','return_url'=>appUrl().'/?payment=donation&order='.$id,
            'cancel_url'=>appUrl().'/?payment=cancel']]]
    ]);
    $provider=$response['id']??null;
    if (!is_string($provider)||$provider==='') reject('PayPal hat keine Bestellung erstellt.',502);
    $db->run('INSERT INTO donations(id,user_id,provider_id,amount,currency,status,created_at) VALUES(?,?,?,?,?,?,?)',
        [$id,$user['id']??null,$provider,$amount,$currency,'CREATED',time()]);
    return ['approveUrl'=>paypalLink($response),'orderId'=>$id];
}
function captureDonation(CupStore $db,array $data): array {
    $id=inputText($data['orderId']??null);
    if (!preg_match('/^[a-f0-9]{32}$/D',$id)) reject('Ungültige Spendenbestellung.',422);
    $row=$db->one('SELECT * FROM donations WHERE id=?',[$id]);
    if (!$row) reject('Spendenbestellung nicht gefunden.',404);
    if ($row['status']==='COMPLETED') return ['ok'=>true];
    $response=paypalRequest('POST','/v2/checkout/orders/'.rawurlencode($row['provider_id']).'/capture');
    $status=$response['status']??'UNKNOWN';
    if ($status!=='COMPLETED') reject('Die Spende ist noch nicht bestätigt.',409);
    $db->run("UPDATE donations SET status='COMPLETED',completed_at=? WHERE id=?", [time(),$id]);
    saveSetting($db,'donation_total',((float)settingValue($db,'donation_total',0))+(float)$row['amount']);
    return ['ok'=>true];
}
function createSubscription(CupStore $db,array $user,array $data): array {
    $id=inputText($data['planId']??null);
    $plan=$db->one('SELECT * FROM subscription_plans WHERE id=? AND active=1',[$id]);
    if (!$plan||$plan['paypal_plan_id']==='') reject('Dieses Abo-Paket ist nicht verfügbar.',404);
    $response=paypalRequest('POST','/v1/billing/subscriptions',[
        'plan_id'=>$plan['paypal_plan_id'],
        'subscriber'=>['email_address'=>$user['email'],'name'=>['given_name'=>$user['full_name']]],
        'application_context'=>['brand_name'=>'CupPilot','user_action'=>'SUBSCRIBE_NOW',
            'return_url'=>appUrl().'/?payment=subscription','cancel_url'=>appUrl().'/?payment=cancel']
    ]);
    $provider=$response['id']??null;
    if (!is_string($provider)||$provider==='') reject('PayPal hat kein Abo erstellt.',502);
    $local=bin2hex(random_bytes(16));
    $db->run('INSERT INTO user_subscriptions(id,user_id,plan_id,provider_id,status,updated_at) VALUES(?,?,?,?,?,?)',
        [$local,$user['id'],$id,$provider,$response['status']??'APPROVAL_PENDING',time()]);
    return ['approveUrl'=>paypalLink($response),'subscriptionId'=>$provider];
}
function handlePaypalWebhook(CupStore $db): array {
    $raw=file_get_contents('php://input',false,null,0,100000);
    if ($raw===false||strlen($raw)>=100000) reject('Ungültige Webhook-Nachricht.',413);
    $event=json_decode($raw,true,32,JSON_THROW_ON_ERROR);
    $webhookId=appEnv('CUPPILOT_PAYPAL_WEBHOOK_ID');
    if ($webhookId==='') reject('PayPal-Webhook ist nicht konfiguriert.',503);
    $headers=[];
    foreach ($_SERVER as $key=>$value) if (str_starts_with($key,'HTTP_PAYPAL_')) $headers[strtolower(substr($key,5))]=$value;
    $verified=paypalRequest('POST','/v1/notifications/verify-webhook-signature',[
        'auth_algo'=>$headers['paypal_auth_algo']??'','cert_url'=>$headers['paypal_cert_url']??'',
        'transmission_id'=>$headers['paypal_transmission_id']??'','transmission_sig'=>$headers['paypal_transmission_sig']??'',
        'transmission_time'=>$headers['paypal_transmission_time']??'','webhook_id'=>$webhookId,'webhook_event'=>$event
    ]);
    if (($verified['verification_status']??'')!=='SUCCESS') reject('Ungültige PayPal-Signatur.',403);
    $resource=$event['resource']??[];$eventType=$event['event_type']??'';
    $resourceId=$resource['id']??null;
    if (is_string($resourceId)&&str_starts_with($eventType,'BILLING.SUBSCRIPTION.')) {
        $status=$resource['status']??$eventType;
        $db->run('UPDATE user_subscriptions SET status=?,started_at=?,updated_at=? WHERE provider_id=?',
            [$status,isset($resource['start_time'])?(int)strtotime($resource['start_time']):null,time(),$resourceId]);
    }
    if ($eventType==='PAYMENT.CAPTURE.COMPLETED') {
        $order=$resource['supplementary_data']['related_ids']['order_id']??null;
        if (is_string($order)) {
            $changed=$db->run('UPDATE donations SET status=?,completed_at=? WHERE provider_id=?',['COMPLETED',time(),$order]);
            if ($changed) {
                $row=$db->one('SELECT amount FROM donations WHERE provider_id=?',[$order]);
                if ($row) saveSetting($db,'donation_total',((float)settingValue($db,'donation_total',0))+(float)$row['amount']);
            }
        }
    }
    return ['ok'=>true];
}
