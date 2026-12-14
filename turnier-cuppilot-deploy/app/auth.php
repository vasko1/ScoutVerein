<?php
declare(strict_types=1);

function limitAttempts(CupStore $db,string $bucket,int $limit,int $period=600): void {
    $now=time();$digest=hash('sha256','rate|'.$bucket);
    $state=$db->one('SELECT hits,until_at FROM throttle WHERE bucket=?',[$digest]);
    if (!$state) {
        $db->run('INSERT INTO throttle (bucket,hits,until_at) VALUES (?,?,?)',[$digest,1,$now+$period]);
        $state=['hits'=>1,'until_at'=>$now+$period];
    } elseif ((int)$state['until_at']<=$now) {
        $db->run('UPDATE throttle SET hits=1,until_at=? WHERE bucket=?',[$now+$period,$digest]);
        $state=['hits'=>1,'until_at'=>$now+$period];
    } else {
        $db->run('UPDATE throttle SET hits=hits+1 WHERE bucket=?',[$digest]);
        $state['hits']=(int)$state['hits']+1;
    }
    if (random_int(1,100)===1) $db->run('DELETE FROM throttle WHERE until_at<=?',[$now]);
    if (($state['hits']??0)>$limit) {
        header('Retry-After: '.max(1,(int)$state['until_at']-$now));
        reject('Zu viele Versuche. Bitte warte einige Minuten.',429);
    }
}
function userInSession(CupStore $db): ?array {
    if (empty($_SESSION['uid'])) return null;
    $u=$db->one('SELECT id,name,email,full_name,street,postal_code,city,country,locale,email_verified,role,disabled,auth_version FROM users WHERE id=?',[$_SESSION['uid']]);
    if (!$u || (int)$u['auth_version']!==(int)$_SESSION['version'] || (int)$u['disabled']) { resetSession(); return null; }
    return $u;
}
function sessionInfo(?array $user): array {
    return ['user'=>$user?[
        'id'=>(int)$user['id'],'name'=>$user['name'],'email'=>$user['email'],'fullName'=>$user['full_name'],
        'locale'=>$user['locale'],'role'=>$user['role'],'admin'=>$user['role']==='admin'
    ]:null,'csrf'=>$_SESSION['csrf']];
}
function requireUser(?array $u): int {
    if (!$u) reject('Bitte melde dich an.',401);
    return (int)$u['id'];
}
function signIn(CupStore $db,int $uid,int $version): array {
    $u=$db->one('SELECT id,name,email,full_name,street,postal_code,city,country,locale,email_verified,role,disabled,auth_version FROM users WHERE id=? AND auth_version=?',[$uid,$version]);
    if (!$u) reject('Bitte melde dich erneut an.',401);
    resetSession();
    $_SESSION['uid']=$uid;$_SESSION['version']=(int)$u['auth_version'];$_SESSION['last']=time();$_SESSION['since']=time();
    return sessionInfo($u);
}
function passwordValue(string $password): string {
    if (mb_strlen($password)<12 || strlen($password)>256 || str_contains($password,"\0")) reject('Dein Passwort braucht mindestens 12 Zeichen und darf höchstens 256 Bytes lang sein.');
    if (defined('PASSWORD_ARGON2ID')) return password_hash($password,PASSWORD_ARGON2ID,['memory_cost'=>32768,'time_cost'=>3,'threads'=>1]);
    return password_hash($password,PASSWORD_BCRYPT,['cost'=>12]);
}
function passwordOk(string $pw,string $hash): bool {
    if (strlen($pw)>256 || str_contains($pw,"\0")) return false;
    return password_verify($pw,$hash);
}
function localeValue(mixed $value): string {
    $value=inputText($value);
    $allowed=['bg','cs','da','de','el','en','es','et','fi','fr','ga','hr','hu','it','lt','lv','mt','nl','pl','pt','ro','sk','sl','sv','sq','bs','sr','mk','cnr','tr'];
    return in_array($value,$allowed,true)?$value:'de';
}
function profileValue(array $data): array {
    $email=mb_strtolower(trim(inputText($data['email']??null)),'UTF-8');
    $fullName=trim(inputText($data['fullName']??null));
    $street=trim(inputText($data['street']??null));
    $postal=trim(inputText($data['postalCode']??null));
    $city=trim(inputText($data['city']??null));
    $country=trim(inputText($data['country']??null));
    if (strlen($email)>254 || !filter_var($email,FILTER_VALIDATE_EMAIL)) reject('Bitte gib eine gültige E-Mail-Adresse ein.');
    foreach ([[$fullName,120,'Name'],[$street,160,'Adresse'],[$postal,20,'Postleitzahl'],[$city,100,'Ort'],[$country,100,'Land']] as [$value,$max,$label]) {
        if ($value===''||mb_strlen($value)>$max||preg_match('/[\x00-\x1f\x7f]/',$value)) reject("Bitte prüfe das Feld $label.");
    }
    return [$email,$fullName,$street,$postal,$city,$country,localeValue($data['locale']??'de')];
}
function authOperation(CupStore $db,?array $user,string $kind,array $data): array {
    $ip=$_SERVER['REMOTE_ADDR']??'0.0.0.0';
    if ($kind==='logout') { resetSession(); return sessionInfo(null); }
    if ($kind==='email') {
        $raw=inputText($data['token']??null);
        if (!preg_match('/^[a-f0-9]{64}$/D',$raw)) reject('Der Bestätigungslink ist ungültig.',422);
        $record=$db->one('SELECT v.user_id FROM email_verifications v JOIN users u ON u.id=v.user_id WHERE v.token_hash=? AND v.expires_at>=?', [hash('sha256',$raw),time()]);
        if (!$record) reject('Der Bestätigungslink ist ungültig oder abgelaufen.',422);
        $userId=(int)$record['user_id'];
        $db->atomic(function() use ($db,$userId,$raw): void {
            $db->run('UPDATE users SET email_verified=1 WHERE id=?',[$userId]);
            $db->run('DELETE FROM email_verifications WHERE token_hash=?',[hash('sha256',$raw)]);
        });
        return ['verified'=>true]+signIn($db,$userId,(int)$db->querySingle('SELECT auth_version FROM users WHERE id=?',[$userId]));
    }
    if ($kind==='verify' || $kind==='replace') reject('Nicht gefunden.',404);
    unset($_SESSION['challenge']);
    if ($kind==='password') {
        $id=requireUser($user);
        limitAttempts($db,'settings|'.$id,8);
        $u=$db->one('SELECT * FROM users WHERE id=? AND auth_version=?',[$id,$user['auth_version']]);
        if (!$u || !passwordOk(inputText($data['password']??null),$u['pw_hash'])) reject('Das aktuelle Passwort ist falsch.',422);
        $hash=passwordValue(inputText($data['next']??null));
        if (!$db->run('UPDATE users SET pw_hash=?,auth_version=auth_version+1 WHERE id=? AND auth_version=?',[$hash,$id,$u['auth_version']])) reject('Bitte melde dich erneut an.',401);
        return signIn($db,$id,(int)$u['auth_version']+1);
    }
    if ($user) reject('Du bist bereits angemeldet.',409);
    if (!in_array($kind,['register','login'],true)) reject('Nicht gefunden.',404);
    $name=trim(inputText($data['name']??null));
    $login=mb_strtolower($name,'UTF-8');
    $password=inputText($data['password']??null);
    limitAttempts($db,'sign|'.$ip,40);
    if (!preg_match('/^[\p{L}0-9][\p{L}0-9._-]{2,31}$/uD',$name)) reject('Der Benutzername braucht 3–32 Zeichen, muss mit Buchstabe oder Ziffer beginnen und darf keine Leerzeichen oder @ enthalten. Erlaubt sind Buchstaben, Ziffern, Punkt, Bindestrich und Unterstrich.');
    limitAttempts($db,'password|'.$login.'|'.$ip,10);
    $u=$db->one('SELECT * FROM users WHERE login=?',[$login]);
    if ($kind==='register') {
        if (!smtpConfigured()) reject('E-Mail-Versand ist nicht eingerichtet. Bitte zuerst im Installer SMTP konfigurieren.',503);
        limitAttempts($db,'register|'.$ip,12,3600);
        [$email,$fullName,$street,$postal,$city,$country,$locale]=profileValue($data);
        if ($u || $db->one('SELECT id FROM users WHERE email=?',[$email])) reject('Dieser Benutzername oder diese E-Mail-Adresse ist bereits vergeben.',409);
        $hash=passwordValue($password);
        $id=$db->atomic(function () use ($db,$name,$login,$email,$fullName,$street,$postal,$city,$country,$locale,$hash): int {
            $role=$db->one('SELECT id FROM users LIMIT 1')?'user':'admin';
            $db->run('INSERT INTO users (name,login,email,full_name,street,postal_code,city,country,locale,email_verified,role,pw_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$name,$login,$email,$fullName,$street,$postal,$city,$country,$locale,0,$role,$hash,time()]);
            return $db->lastInsertRowID();
        });
        try { sendVerificationMail($db,$id,$email,$fullName,$locale); }
        catch (Throwable) { $db->run('DELETE FROM users WHERE id=?',[$id]); reject('Konto konnte nicht angelegt werden, da die Bestätigungs-E-Mail nicht gesendet werden konnte.',503); }
        return ['emailPending'=>true,'email'=>$email,'csrf'=>$_SESSION['csrf']];
    }
    if (!$u || !passwordOk($password,$u['pw_hash']) || (int)$u['disabled']) reject('Benutzername oder Passwort ist falsch.',422);
    if (!(int)$u['email_verified']) reject('Bitte bestätige zuerst deine E-Mail-Adresse.',403);
    return signIn($db,(int)$u['id'],(int)$u['auth_version']);
}
