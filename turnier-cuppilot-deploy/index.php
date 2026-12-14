<?php
declare(strict_types=1);

ini_set('display_errors','0');
umask(0077);
if (PHP_VERSION_ID<80200 || !class_exists('PDO') || !extension_loaded('pdo_mysql') || !extension_loaded('gd')||
    !extension_loaded('mbstring')||!extension_loaded('openssl')||!extension_loaded('session')||
    !function_exists('imagejpeg')||!function_exists('imagepng')) {
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    exit('CupPilot benötigt PHP ab 8.2 mit PDO MySQL, GD (JPEG und PNG), OpenSSL, Sessions und mbstring.');
}
$root=__DIR__;
require_once $root.'/app/bootstrap.php';
require_once $root.'/app/config.php';
require_once $root.'/app/installer.php';
require_once $root.'/app/mail.php';
require_once $root.'/app/auth.php';
require_once $root.'/app/media.php';
require_once $root.'/app/rules.php';
require_once $root.'/app/admin.php';
require_once $root.'/app/payments.php';
require_once $root.'/app/tournaments.php';
securityHeaders();

function shellPage(string $root): never {
    $dir=$root.'/src/';
    $read=static fn(string $name): string=>file_get_contents($dir.$name);
    $css=$read('style.css')."\n".$read('directory.css')."\n".$read('account.css')."\n".$read('branding.css');
    $css=str_replace(['stadion.jpg','inter.woff2'],['data:image/jpeg;base64,'.base64_encode($read('stadion.jpg')),
        'data:font/woff2;base64,'.base64_encode($read('inter.woff2'))],$css);
    $parts=['locales','qr','icons','crests','plan-model','engine','shared','i18n','ui','directory','account','admin','payments','branding','actions'];
    $js=implode("\n;\n",array_map(static fn($f)=>$read($f.'.js'),$parts));
    $nonce=base64_encode(random_bytes(18));
    $html=strtr($read('index.html'),[
        '<script id="appScript">'=>'<script nonce="'.$nonce.'" id="appScript">',
        '/*CODE*/'=>$js,'/*STYLE*/'=>$css,
        '<!--LICENSES-->'=>'<!-- '.str_replace('--','—',$read('Lucide-LICENSE')."\n".$read('Inter-LICENSE')."\n".$read('QR-LICENSE')).' -->'
    ]);
    header("Content-Security-Policy: default-src 'none'; script-src 'nonce-$nonce'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'");
    header('Content-Type: text/html; charset=utf-8');
    echo $html;exit;
}

try {
    $dir=privateDir();
    setupSession($dir);
    $api=trim(inputText($_GET['api']??''),'/');
    if (!is_file(installationConfigPath($dir))) installerHandle($dir);
    $config=appConfigValues($dir);
    setAppConfig($config);

    $method=$_SERVER['REQUEST_METHOD'];
    if ($method==='POST') {
        $override=strtoupper(inputText($_GET['_method']??$_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE']??''));
        if (in_array($override,['PUT','DELETE'],true)) $method=$override;
        elseif (preg_match('~^cups/[a-f0-9]{32}$~D',$api)) $method='PUT';
    }
    if ($api==='' && !isset($_GET['media']) && ($method==='GET'||$method==='HEAD')) shellPage($root);

    $db=new CupStore($config);
    $user=userInSession($db);
    if ($method==='GET') {
        if (isset($_GET['media'])) serveImage($db,$user,inputText($_GET['media']));
        if ($api==='session') sendJson(sessionInfo($user));
        if ($api==='mine'||$api==='cups') sendJson(directoryResults($db,$user,$api==='mine'));
        if ($api==='payments/catalog') sendJson(paymentCatalog($db,$user));
        if (str_starts_with($api,'admin/plans')) {
            requireAdmin($user);sendJson(['items'=>subscriptionPlans($db,false,true)]);
        }
        if (str_starts_with($api,'admin/')) sendJson(adminOperation($db,$user,substr($api,6),$method));
        if (preg_match('~^cups/([a-f0-9]{32})$~D',$api,$matches)) sendJson($db->atomic(fn()=>cupDetail($db,$matches[1],$user),true));
        reject('Nicht gefunden.',404);
    }
    if ($method==='POST'&&$api==='payments/webhook') sendJson(handlePaypalWebhook($db));
    checkWrite();
    if ($api==='media'&&$method==='POST') sendJson(uploadImage($db,requireUser($user)),201);
    $data=jsonBody();
    if ($method==='POST'&&str_starts_with($api,'auth/')) sendJson(authOperation($db,$user,substr($api,5),$data));
    if (str_starts_with($api,'admin/plans')) {
        requireAdmin($user);sendJson(planOperation($db,trim(substr($api,11),'/'),$method,$data));
    }
    if (str_starts_with($api,'admin/')) sendJson(adminOperation($db,$user,substr($api,6),$method,$data));
    if ($api==='payments/donation'&&$method==='POST') sendJson(createDonation($db,$user,$data),201);
    if ($api==='payments/donation/capture'&&$method==='POST') sendJson(captureDonation($db,$data));
    if ($api==='payments/subscription'&&$method==='POST') {
        requireUser($user);sendJson(createSubscription($db,$user,$data),201);
    }
    if ($api==='cups'&&$method==='POST') {
        if (($data['_delete']??false)===true) {
            $id=inputText($data['id']??'');
            sendJson(saveTournament($db,$user,'DELETE',$id,$data),200);
        }
        $item=$data['item']??null;
        if (is_array($item) && isset($item['id'],$item['rev'])) {
            sendJson(saveTournament($db,$user,'PUT',inputText($item['id']),$data),200);
        }
    }
    if (preg_match('~^cups(?:/([a-f0-9]{32}))?$~D',$api,$matches))
        sendJson(saveTournament($db,$user,$method,$matches[1]??null,$data),$method==='POST'?201:200);
    reject('Nicht gefunden.',404);
} catch (ClientFault $e) {
    sendJson(['error'=>$e->getMessage()],$e->getCode());
} catch (Throwable $e) {
    error_log('CupPilot '.get_class($e).' in '.basename($e->getFile()).' line '.$e->getLine());
    sendJson(['error'=>'Serverfehler. Bitte prüfe Installation, MySQL und Speicherrechte.'],500);
}
