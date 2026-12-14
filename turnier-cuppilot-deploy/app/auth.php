<?php
declare(strict_types=1);

function base32Secret(string $bytes): string {
    $alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $out='';$buffer=0;$bits=0;
    foreach (unpack('C*',$bytes) as $byte) {
        $buffer=($buffer<<8)|$byte;$bits+=8;
        while ($bits>=5) { $bits-=5;$out.=$alphabet[($buffer>>$bits)&31]; }
        $buffer &= (1<<$bits)-1;
    }
    if ($bits) $out.=$alphabet[$buffer<<(5-$bits)];
    return $out;
}
// RFC 6238, 30 seconds, HMAC-SHA1. The input is the raw secret, not the setup string.
function totp(string $key,int $step): string {
    $h=hash_hmac('sha1',pack('N2',$step>>32,$step&0xffffffff),$key,true);
    $i=ord($h[19])&15;
    $value=unpack('N',substr($h,$i,4))[1]&0x7fffffff;
    return str_pad((string)($value%1000000),6,'0',STR_PAD_LEFT);
}
function factorStep(string $secret,string $input): ?int {
    if (!preg_match('/^\d{6}$/D',$input)) return null;
    $now=intdiv(time(),30);
    foreach ([$now,$now-1,$now+1] as $step) if (hash_equals(totp($secret,$step),$input)) return $step;
    return null;
}
function wrapSecret(string $secret,string $login): string {
    $iv=random_bytes(12);
    $cipher=openssl_encrypt($secret,'aes-256-gcm',CUP_KEY,OPENSSL_RAW_DATA,$iv,$tag,'CupPilot|'.$login,16);
    if ($cipher===false) throw new RuntimeException('Factor encryption');
    return base64_encode($iv.$tag.$cipher);
}
function unwrapSecret(string $value,string $login): string {
    $raw=base64_decode($value,true);
    if ($raw===false || strlen($raw)!==48) throw new RuntimeException('Bad factor');
    $secret=openssl_decrypt(substr($raw,28),'aes-256-gcm',CUP_KEY,OPENSSL_RAW_DATA,substr($raw,0,12),substr($raw,12,16),'CupPilot|'.$login);
    if ($secret===false) throw new RuntimeException('Factor decryption');
    return $secret;
}
function limitAttempts(CupStore $db,string $bucket,int $limit,int $period=600): void {
    $now=time();$digest=hash_hmac('sha256','rate|'.$bucket,CUP_KEY);
    $db->run('INSERT INTO throttle (bucket,hits,until_at) VALUES (?,1,?)
      ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN until_at<=? THEN 1 ELSE hits+1 END,
      until_at=CASE WHEN until_at<=? THEN excluded.until_at ELSE until_at END',[$digest,$now+$period,$now,$now]);
    $state=$db->one('SELECT hits,until_at FROM throttle WHERE bucket=?',[$digest]);
    if (random_int(1,100)===1) $db->run('DELETE FROM throttle WHERE until_at<=?',[$now]);
    if ($state['hits']>$limit) {
        header('Retry-After: '.max(1,$state['until_at']-$now));
        reject('Zu viele Versuche. Bitte warte einige Minuten.',429);
    }
}
function userInSession(CupStore $db): ?array {
    if (empty($_SESSION['uid'])) return null;
    $u=$db->one('SELECT id,name,auth_version FROM users WHERE id=?',[$_SESSION['uid']]);
    if (!$u || $u['auth_version']!==$_SESSION['version']) {resetSession();return null;}
    return $u;
}
function sessionInfo(?array $user): array {
    return ['user'=>$user?['name'=>$user['name']]:null,'csrf'=>$_SESSION['csrf']];
}
function requireUser(?array $u): int {
    if (!$u) reject('Bitte melde dich an.',401);
    return $u['id'];
}
function signIn(CupStore $db,int $uid,int $version,?int $lastFactor=null): array {
    $u=$db->one('SELECT id,name,auth_version FROM users WHERE id=? AND auth_version=?',[$uid,$version]);
    if (!$u) reject('Bitte melde dich erneut an.',401);
    resetSession();
    $_SESSION['uid']=$uid;$_SESSION['version']=$u['auth_version'];
    $_SESSION['last']=time();
    $_SESSION['since']=$lastFactor??time();
    return sessionInfo($u);
}
function passwordValue(string $password): string {
    if (mb_strlen($password)<12 || strlen($password)>256 || str_contains($password,"\0"))
        reject('Dein Passwort braucht mindestens 12 Zeichen und darf höchstens 256 Bytes lang sein.');
    if (defined('PASSWORD_ARGON2ID')) return password_hash($password,PASSWORD_ARGON2ID,['memory_cost'=>32768,'time_cost'=>3,'threads'=>1]);
    // Use fixed-length encoded material to avoid the bcrypt password length limit.
    return 'p1:'.password_hash(base64_encode(hash_hmac('sha384','pass|'.$password,CUP_KEY,true)),PASSWORD_BCRYPT,['cost'=>12]);
}
function passwordOk(string $pw,string $hash): bool {
    if (strlen($pw)>256 || str_contains($pw,"\0")) return false;
    if (str_starts_with($hash,'p1:')) return password_verify(base64_encode(hash_hmac('sha384','pass|'.$pw,CUP_KEY,true)),substr($hash,3));
    return password_verify($pw,$hash);
}
function recoveryDigest(string $s,int $id): string {
    return hash_hmac('sha256','backup|'.$id.'|'.$s,CUP_KEY);
}
function replaceCodes(CupStore $db,int $id): array {
    $db->run('DELETE FROM recovery WHERE user_id=?',[$id]);
    $list=[];
    for ($i=0;$i<8;$i++) {
        $s=strtoupper(token(10));
        $db->run('INSERT INTO recovery (user_id,digest) VALUES (?,?)',[$id,recoveryDigest($s,$id)]);
        $list[]=implode('-',str_split($s,5));
    }
    return $list;
}
function initiateFactor(array $p): array {
    $secret=random_bytes(20);$p['secret']=wrapSecret($secret,$p['login']);$p['expires']=time()+600;
    $_SESSION['challenge']=$p;
    $key=base32Secret($secret);
    return ['setup'=>$key,'uri'=>'otpauth://totp/CupPilot:'.rawurlencode($p['name']).'?secret='.$key.'&issuer=CupPilot&algorithm=SHA1&digits=6&period=30'];
}
function verifyFactor(CupStore $db,?array $user,string $input): array {
    $pending=$_SESSION['challenge']??null;
    if (!$pending || $pending['expires']<time()) {
        unset($_SESSION['challenge']);
        reject('Diese Anmeldung ist abgelaufen. Bitte beginne erneut.',410);
    }
    $code=strtoupper(preg_replace('/[\s-]/','',$input));
    limitAttempts($db,'otp|'.$pending['login'].'|'.$_SERVER['REMOTE_ADDR'],8,300);
    limitAttempts($db,'otp-account|'.$pending['login'],18,300);
    $invalid='Code ungültig oder schon verwendet. Probiere den nächsten Code.';
    if ($pending['kind']==='login') {
        $record=$db->one('SELECT * FROM users WHERE id=? AND auth_version=?',[$pending['id'],$pending['version']]);
        if (!$record || $user) reject('Bitte melde dich erneut an.',410);
        $step=factorStep(unwrapSecret($record['factor'],$record['login']),$code);
        $id=$record['id'];$backup=false;
        if ($step!==null) {
            $ok=$db->run('UPDATE users SET last_step=? WHERE id=? AND auth_version=? AND last_step<?',[$step,$id,$record['auth_version'],$step]);
        } elseif (preg_match('/^[A-F0-9]{20}$/D',$code)) {
            $ok=$db->run('DELETE FROM recovery WHERE user_id=? AND digest=? AND EXISTS (SELECT 1 FROM users WHERE id=? AND auth_version=?)',
                [$id,recoveryDigest($code,$id),$id,$record['auth_version']]);
            $backup=true;
        } else $ok=0;
        if (!$ok) reject($invalid,422);
        return signIn($db,$id,$record['auth_version'])+['recovered'=>$backup];
    }
    $step=factorStep(unwrapSecret($pending['secret'],$pending['login']),$code);
    if ($step===null) reject($invalid,422);
    [$id,$codes]=$db->atomic(function () use ($db,$pending,$user,$step) {
        $wrapped=$pending['secret'];
        if ($pending['kind']==='create' && !$user) {
            if (!$db->run('INSERT OR IGNORE INTO users (name,login,pw_hash,factor,last_step,created_at) VALUES(?,?,?,?,?,?)',
                [$pending['name'],$pending['login'],$pending['pw_hash'],$wrapped,$step,time()])) reject('Dieser Benutzername ist bereits vergeben.',409);
            $id=$db->lastInsertRowID();
        } elseif ($pending['kind']==='replace' && $user && $pending['id']===$user['id']) {
            $id=$user['id'];
            if (!$db->run('UPDATE users SET factor=?,last_step=?,auth_version=auth_version+1 WHERE id=? AND auth_version=?',
                [$wrapped,$step,$id,$pending['version']])) reject('Bitte melde dich erneut an.',401);
        } else reject('Bitte beginne erneut.',410);
        return [$id,replaceCodes($db,$id)];
    });
    return signIn($db,$id,$pending['kind']==='create'?1:$pending['version']+1)+['codes'=>$codes];
}
function authOperation(CupStore $db,?array $user,string $kind,array $data): array {
    $ip=$_SERVER['REMOTE_ADDR'];
    if ($kind==='logout') {resetSession();return sessionInfo(null);}
    if ($kind==='verify') return verifyFactor($db,$user,inputText($data['code']??null));
    unset($_SESSION['challenge']);
    $password=inputText($data['password']??null);
    if ($kind==='replace'||$kind==='password') {
        $id=requireUser($user);
        limitAttempts($db,'settings|'.$id,8);
        $u=$db->one('SELECT * FROM users WHERE id=? AND auth_version=?',[$id,$user['auth_version']]);
        if (!$u||!passwordOk($password,$u['pw_hash'])) reject('Das aktuelle Passwort ist falsch.',422);
        if ($kind==='replace') {
            if (time()-$_SESSION['since']>600) reject('Melde dich zur Bestätigung zuerst neu an. Nutze dafür bei Bedarf einen Ersatzcode.',422);
            return initiateFactor(['kind'=>'replace','id'=>$id,'login'=>$u['login'],'name'=>$u['name'],'version'=>$u['auth_version']]);
        }
        $hash=passwordValue(inputText($data['next']??null));
        if (!$db->run('UPDATE users SET pw_hash=?,auth_version=auth_version+1 WHERE id=? AND auth_version=?',[$hash,$id,$u['auth_version']]))
            reject('Bitte melde dich erneut an.',401);
        return signIn($db,$id,$u['auth_version']+1,$_SESSION['since']);
    }
    if ($user) reject('Du bist bereits angemeldet.',409);
    if (!in_array($kind,['register','login'],true)) reject('Nicht gefunden.',404);
    $name=trim(inputText($data['name']??null));
    $login=mb_strtolower($name,'UTF-8');
    limitAttempts($db,'sign|'.$ip,40);
    if (!preg_match('/^[\p{L}0-9][\p{L}0-9._-]{2,31}$/uD',$name))
        reject('Nutze 3–32 Buchstaben oder Ziffern. Punkt, Bindestrich und Unterstrich sind im Namen erlaubt.');
    limitAttempts($db,'password|'.$login.'|'.$ip,10);
    $u=$db->one('SELECT * FROM users WHERE login=?',[$login]);
    if ($kind==='register') {
        limitAttempts($db,'register|'.$ip,12,3600);
        if ($u) reject('Dieser Benutzername ist bereits vergeben.',409);
        return initiateFactor(['kind'=>'create','name'=>$name,'login'=>$login,'pw_hash'=>passwordValue($password)]);
    }
    limitAttempts($db,'signin-account|'.$login,30);
    if (!$u) {
        // Run a password hash even for an unknown account.
        passwordValue(token(16));reject('Benutzername oder Passwort ist falsch.',422);
    }
    if (!passwordOk($password,$u['pw_hash'])) reject('Benutzername oder Passwort ist falsch.',422);
    $_SESSION['challenge']=['kind'=>'login','login'=>$login,'id'=>$u['id'],'version'=>$u['auth_version'],'expires'=>time()+300];
    return ['challenge'=>true];
}
