<?php
declare(strict_types=1);

function requireAdmin(?array $user): array {
    if (!$user) reject('Bitte melde dich an.',401);
    if (($user['role']??'')!=='admin') reject('Administratorrechte sind erforderlich.',403);
    return $user;
}
function settingValue(CupStore $db,string $key,mixed $fallback=null): mixed {
    $row=$db->one('SELECT `value` FROM app_settings WHERE `key`=?',[$key]);
    if (!$row) return $fallback;
    try { return json_decode($row['value'],true,32,JSON_THROW_ON_ERROR); }
    catch (JsonException) { throw new RuntimeException('Invalid app setting'); }
}
function saveSetting(CupStore $db,string $key,mixed $value): void {
    $json=encoded(['value'=>$value]);
    $decoded=json_decode($json,true,16,JSON_THROW_ON_ERROR)['value'];
    $db->run('INSERT INTO app_settings(`key`,`value`) VALUES(?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)',[$key,encoded($decoded)]);
}
function adminOverview(CupStore $db): array {
    return [
        'users'=>(int)$db->querySingle('SELECT COUNT(*) FROM users'),
        'verified'=>(int)$db->querySingle('SELECT COUNT(*) FROM users WHERE email_verified=1'),
        'cups'=>(int)$db->querySingle('SELECT COUNT(*) FROM cups'),
        'published'=>(int)$db->querySingle('SELECT COUNT(*) FROM cups WHERE published=1'),
        'activeSubscriptions'=>(int)$db->querySingle("SELECT COUNT(*) FROM user_subscriptions WHERE status='ACTIVE'"),
        'donationTotal'=>settingValue($db,'donation_total',0),
        'paypalConfigured'=>paypalConfigured(),
        'smtpConfigured'=>smtpConfigured(),
    ];
}
function adminUsers(CupStore $db): array {
    return $db->rows('SELECT id,name,email,full_name,street,postal_code,city,country,locale,email_verified,role,disabled,created_at FROM users ORDER BY id DESC');
}
function adminCups(CupStore $db): array {
    return array_map(function(array $row) {
        $row['id']=(string)$row['id'];$row['published']=(bool)$row['published'];
        $row['summary']=json_decode($row['summary'],true,32,JSON_THROW_ON_ERROR);
        return $row;
    },$db->rows('SELECT c.id,c.owner,c.rev,c.published,c.state,c.changed,c.summary,u.name AS owner_name,u.email AS owner_email FROM cups c JOIN users u ON u.id=c.owner ORDER BY c.changed DESC'));
}
function adminOperation(CupStore $db,?array $user,string $route,string $method,array $data=[]): array {
    $admin=requireAdmin($user);
    if ($method==='GET') {
        return match($route){
            'overview'=>adminOverview($db),
            'users'=>['items'=>adminUsers($db)],
            'cups'=>['items'=>adminCups($db)],
            'plans'=>['items'=>subscriptionPlans($db,false)],
            'settings'=>['donations'=>settingValue($db,'donations',['enabled'=>false,'currency'=>'EUR'])],
            default=>reject('Nicht gefunden.',404),
        };
    }
    if ($method==='PUT'&&preg_match('~^users/(\d+)$~D',$route,$m)) {
        $id=(int)$m[1];$target=$db->one('SELECT id,role FROM users WHERE id=?',[$id]);
        if (!$target) reject('Benutzer nicht gefunden.',404);
        $role=$data['role']??$target['role'];$disabled=(int)($data['disabled']??0);
        if (!in_array($role,['user','admin'],true)||!in_array($disabled,[0,1],true)) reject('Ungültige Benutzeränderung.',422);
        if ($id===$admin['id']&&($role!=='admin'||$disabled)) reject('Das eigene Administrator-Konto kann nicht gesperrt werden.',422);
        if ($role!=='admin'&&(int)$db->querySingle("SELECT COUNT(*) FROM users WHERE role='admin' AND disabled=0")<=1&&$target['role']==='admin')
            reject('Mindestens ein Administrator muss aktiv bleiben.',422);
        $db->run('UPDATE users SET role=?,disabled=? WHERE id=?',[$role,$disabled,$id]);
        if ($disabled) $db->run('UPDATE users SET auth_version=auth_version+1 WHERE id=?',[$id]);
        return ['item'=>$db->one('SELECT id,name,email,role,disabled,email_verified FROM users WHERE id=?',[$id])];
    }
    if ($method==='PUT'&&preg_match('~^cups/([a-f0-9]{32})$~D',$route,$m)) {
        $row=$db->one('SELECT id,rev FROM cups WHERE id=?',[$m[1]]);
        if (!$row) reject('Turnier nicht gefunden.',404);
        if (!array_key_exists('published',$data)) reject('Ungültige Turnieränderung.',422);
        $published=(bool)$data['published'];
        $db->run('UPDATE cups SET published=?,changed=?,rev=rev+1 WHERE id=?',[(int)$published,time(),$m[1]]);
        return ['ok'=>true,'published'=>$published];
    }
    if ($method==='DELETE'&&preg_match('~^cups/([a-f0-9]{32})$~D',$route,$m)) {
        if (!$db->run('DELETE FROM cups WHERE id=?',[$m[1]])) reject('Turnier nicht gefunden.',404);
        return ['ok'=>true];
    }
    if ($route==='settings'&&$method==='PUT') {
        $settings=$data['donations']??[];
        if (!is_array($settings)||!is_bool($settings['enabled']??null)||!preg_match('/^[A-Z]{3}$/D',inputText($settings['currency']??'')))
            reject('Ungültige Spendeneinstellungen.',422);
        saveSetting($db,'donations',['enabled'=>$settings['enabled'],'currency'=>$settings['currency']]);
        return ['ok'=>true];
    }
    reject('Nicht gefunden.',404);
}
