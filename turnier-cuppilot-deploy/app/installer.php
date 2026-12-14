<?php
declare(strict_types=1);

function installerSaveConfig(string $path,array $config): void {
    $export=var_export($config,true);
    $content="<?php\nreturn ".$export.";\n";
    if (file_put_contents($path,$content,LOCK_EX)===false) throw new RuntimeException('Installationsdatei konnte nicht gespeichert werden.');
    @chmod($path,0600);
}
function installerValidate(array $input): array {
    $dbHost=trim(inputText($input['dbHost']??''));
    $dbPort=(int)trim(inputText($input['dbPort']??'3306'));
    $dbName=trim(inputText($input['dbName']??''));
    $dbUser=trim(inputText($input['dbUser']??''));
    $dbPass=inputText($input['dbPass']??'');
    $publicUrl=rtrim(trim(inputText($input['publicUrl']??'')),'/');
    $smtpHost=trim(inputText($input['smtpHost']??''));
    $smtpPort=(int)trim(inputText($input['smtpPort']??'587'));
    $smtpUser=trim(inputText($input['smtpUser']??''));
    $smtpPass=inputText($input['smtpPass']??'');
    $smtpFrom=trim(inputText($input['smtpFrom']??''));
    $smtpEncryption=strtolower(trim(inputText($input['smtpEncryption']??'tls')));
    $paypalEnv=strtolower(trim(inputText($input['paypalEnv']??'sandbox')));
    $paypalClient=trim(inputText($input['paypalClientId']??''));
    $paypalSecret=inputText($input['paypalSecret']??'');
    $paypalWebhook=trim(inputText($input['paypalWebhookId']??''));

    if ($dbHost==='' || $dbName==='' || $dbUser==='') reject('Bitte alle MySQL-Pflichtfelder ausfüllen.',422);
    if (!preg_match('/^[A-Za-z0-9_.-]+$/D',$dbName)) reject('Der Datenbankname enthält ungültige Zeichen.',422);
    if ($dbPort<1 || $dbPort>65535) reject('Der MySQL-Port ist ungültig.',422);
    if ($publicUrl!=='' && !filter_var($publicUrl,FILTER_VALIDATE_URL)) reject('Die öffentliche URL ist ungültig.',422);
    if ($smtpHost==='' || $smtpFrom==='' || !filter_var($smtpFrom,FILTER_VALIDATE_EMAIL)) reject('Bitte eine gültige SMTP-Konfiguration eintragen.',422);
    if ($smtpPort<1 || $smtpPort>65535) reject('Der SMTP-Port ist ungültig.',422);
    if (!in_array($smtpEncryption,['tls','ssl','none'],true)) reject('SMTP-Verschlüsselung ist ungültig.',422);
    if (!in_array($paypalEnv,['sandbox','live'],true)) reject('PayPal-Modus ist ungültig.',422);

    return [
        'CUPPILOT_PUBLIC_URL'=>$publicUrl,
        'CUPPILOT_DB_HOST'=>$dbHost,
        'CUPPILOT_DB_PORT'=>(string)$dbPort,
        'CUPPILOT_DB_NAME'=>$dbName,
        'CUPPILOT_DB_USER'=>$dbUser,
        'CUPPILOT_DB_PASSWORD'=>$dbPass,
        'CUPPILOT_SMTP_HOST'=>$smtpHost,
        'CUPPILOT_SMTP_PORT'=>(string)$smtpPort,
        'CUPPILOT_SMTP_USER'=>$smtpUser,
        'CUPPILOT_SMTP_PASSWORD'=>$smtpPass,
        'CUPPILOT_SMTP_FROM'=>$smtpFrom,
        'CUPPILOT_SMTP_ENCRYPTION'=>$smtpEncryption,
        'CUPPILOT_PAYPAL_ENV'=>$paypalEnv,
        'CUPPILOT_PAYPAL_CLIENT_ID'=>$paypalClient,
        'CUPPILOT_PAYPAL_SECRET'=>$paypalSecret,
        'CUPPILOT_PAYPAL_WEBHOOK_ID'=>$paypalWebhook,
    ];
}
function installerApplySchema(array $config): void {
    $host=$config['CUPPILOT_DB_HOST'];
    $port=(int)$config['CUPPILOT_DB_PORT'];
    $name=$config['CUPPILOT_DB_NAME'];
    $user=$config['CUPPILOT_DB_USER'];
    $pass=$config['CUPPILOT_DB_PASSWORD'];
    $root=new PDO("mysql:host=$host;port=$port;charset=utf8mb4",$user,$pass,[
        PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES=>false,
    ]);
    $root->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $db=new PDO("mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4",$user,$pass,[
        PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES=>false,
    ]);
    $schema=file_get_contents(__DIR__.'/schema.sql');
    if (!is_string($schema) || trim($schema)==='') throw new RuntimeException('Schema fehlt.');
    foreach (array_filter(array_map('trim',explode(';',$schema))) as $statement) {
        $db->exec($statement);
    }
}
function installerHandle(string $storageDir): never {
    if ($_SERVER['REQUEST_METHOD']==='POST') {
        try {
            $data=jsonBody();
            $config=installerValidate($data);
            installerApplySchema($config);
            installerSaveConfig(installationConfigPath($storageDir),$config);
            sendJson(['ok'=>true,'message'=>'Installation abgeschlossen.']);
        } catch (ClientFault $e) {
            sendJson(['error'=>$e->getMessage()],$e->getCode());
        } catch (Throwable $e) {
            sendJson(['error'=>'Installation fehlgeschlagen: '.$e->getMessage()],500);
        }
    }
    $csrf=$_SESSION['csrf']??'';
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'.
    '<title>CupPilot Installation</title><style>body{font-family:system-ui;margin:0;background:#f4f6fb;color:#111}.wrap{max-width:760px;margin:32px auto;padding:24px;background:#fff;border-radius:14px;box-shadow:0 10px 24px rgba(0,0,0,.08)}h1{margin-top:0}fieldset{border:1px solid #dfe3ef;border-radius:10px;padding:14px 14px 2px;margin:0 0 16px}label{display:block;font-weight:600;margin:0 0 10px}input,select{width:100%;padding:10px;border:1px solid #c9d0e2;border-radius:8px}button{padding:10px 14px;border:0;border-radius:9px;background:#633ff2;color:#fff;font-weight:700;cursor:pointer}.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}.muted{color:#4b5672;font-size:.92rem}.ok{color:#0a7f37}.err{color:#b00020;white-space:pre-wrap}</style></head><body>'.
    '<main class="wrap"><h1>CupPilot installieren</h1><p class="muted">MySQL, SMTP und optionale PayPal-Daten eingeben. Danach ist die App sofort nutzbar.</p>'.
    '<form id="f"><fieldset><legend>MySQL</legend><div class="row"><label>Host<input name="dbHost" required></label><label>Port<input name="dbPort" value="3306" required></label></div><div class="row"><label>Datenbankname<input name="dbName" required></label><label>Benutzer<input name="dbUser" required></label></div><label>Passwort<input type="password" name="dbPass"></label></fieldset>'.
    '<fieldset><legend>Öffentliche URL</legend><label>URL (optional)<input name="publicUrl" placeholder="https://deine-domain.de/turnier"></label></fieldset>'.
    '<fieldset><legend>SMTP (für Mail-Bestätigungslink)</legend><div class="row"><label>SMTP Host<input name="smtpHost" required></label><label>SMTP Port<input name="smtpPort" value="587" required></label></div><div class="row"><label>SMTP Benutzer<input name="smtpUser"></label><label>Verschlüsselung<select name="smtpEncryption"><option value="tls">TLS</option><option value="ssl">SSL</option><option value="none">Keine</option></select></label></div><label>SMTP Passwort<input type="password" name="smtpPass"></label><label>Absender E-Mail<input type="email" name="smtpFrom" required></label></fieldset>'.
    '<fieldset><legend>PayPal (optional)</legend><div class="row"><label>Modus<select name="paypalEnv"><option value="sandbox">Sandbox</option><option value="live">Live</option></select></label><label>Webhook-ID<input name="paypalWebhookId"></label></div><label>Client ID<input name="paypalClientId"></label><label>Secret<input type="password" name="paypalSecret"></label></fieldset>'.
    '<button type="submit">Installation starten</button><p id="msg" class="muted"></p><pre id="err" class="err"></pre></form></main>'.
    '<script>const f=document.getElementById("f"),m=document.getElementById("msg"),e=document.getElementById("err");f.onsubmit=async ev=>{ev.preventDefault();m.textContent="Installiere...";e.textContent="";const data=Object.fromEntries(new FormData(f));const r=await fetch("index.php?api=install/setup",{method:"POST",headers:{"Content-Type":"application/json","X-CSRF-Token":"'.htmlspecialchars($csrf,ENT_QUOTES).'"},body:JSON.stringify(data)});const j=await r.json();if(!r.ok){m.textContent="";e.textContent=j.error||"Fehler";return;}m.className="ok";m.textContent=j.message+" Seite wird neu geladen...";setTimeout(()=>location.href="index.php",1200);};</script>'.
    '</body></html>';
    exit;
}
