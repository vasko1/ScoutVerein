<?php
declare(strict_types=1);

function searchKey(string $value,bool $city=false): string {
    $s=mb_strtolower(trim($value),'UTF-8');
    $s=strtr($s,['ß'=>'ss','ä'=>'ae','ö'=>'oe','ü'=>'ue','á'=>'a','à'=>'a','é'=>'e','è'=>'e','ê'=>'e','ó'=>'o','í'=>'i','č'=>'c','š'=>'s','ž'=>'z','ć'=>'c']);
    return preg_replace('/\s+/u',' ',$city?strtr($s,['ae'=>'a','oe'=>'o','ue'=>'u']):$s);
}
function directoryResults(CupStore $db,?array $user,bool $mine): array {
    $where=$mine?'owner=?':'published=1';
    $args=$mine?[requireUser($user)]:[];
    $terms=['city'=>'instr(city_key,?)>0','q'=>'instr(name_key,?)>0','zip'=>'zip LIKE ?','sport'=>'sport=?','state'=>'state=?'];
    foreach ($terms as $key=>$clause) {
        $v=trim(inputText($_GET[$key]??null));
        if ($v==='') continue;
        if (strlen($v)>380) reject('Eingabe zu lang.');
        if ($key==='zip'&&!preg_match('/^\d{1,5}$/D',$v)) reject('Bitte eine PLZ oder die ersten Ziffern eingeben.');
        $args[]=match($key){'zip'=>$v.'%','city'=>searchKey($v,true),'q'=>searchKey($v),default=>$v};
        $where.=' AND '.$clause;
    }
    $offset=max(0,min(10000000,(int)inputText($_GET['offset']??'0')));
    $order=$mine?'changed DESC':"CASE state WHEN 'live' THEN 0 WHEN 'break' THEN 1 WHEN 'planned' THEN 2 ELSE 3 END, CASE WHEN state='done' THEN starts END DESC, starts ASC";
    $total=(int)($db->querySingle("SELECT COUNT(*) FROM cups WHERE $where",$args)??0);
    $rows=$db->rows("SELECT id,summary,published FROM cups WHERE $where ORDER BY $order,id LIMIT 24 OFFSET ?",[...$args,$offset]);
    $items=[];
    foreach ($rows as $row) {
        $items[]=json_decode($row['summary'],true,16,JSON_THROW_ON_ERROR)+['id'=>$row['id'],'published'=>(bool)$row['published']];
    }
    return ['items'=>$items,'total'=>$total,'hasEntries'=>!!$items||(!$mine&&!!$db->one('SELECT id FROM cups WHERE published=1 LIMIT 1'))];
}
function cupDetail(CupStore $db,string $id,?array $user): array {
    $uid=(int)($user['id']??0);
    $row=$db->one('SELECT owner,rev,payload,header_id FROM cups WHERE id=? AND (published=1 OR owner=?)',[$id,$uid]);
    if (!$row) reject('Dieses Turnier ist nicht verfügbar.',404);
    $sponsors=[];
    foreach ($db->rows('SELECT name,url,logo_id FROM sponsors WHERE cup_id=? ORDER BY position',[$id]) as $s) {
        $sponsors[]=['name'=>$s['name'],'url'=>$s['url'],'logo'=>mediaPath($s['logo_id'])];
    }
    $item=json_decode($row['payload'],true,32,JSON_THROW_ON_ERROR);
    $item+=['id'=>$id,'owner'=>(int)$row['owner'],'rev'=>(int)$row['rev'],'sponsors'=>$sponsors,'header'=>mediaPath($row['header_id'])];
    return ['item'=>$item,'mine'=>$uid===(int)$row['owner']];
}
function saveTournament(CupStore $db,?array $user,string $method,?string $id,array $data): array {
    $uid=requireUser($user);
    $creating=$method==='POST'&&$id===null;
    if (!$creating && (!$id||!in_array($method,['PUT','DELETE'],true))) reject('Ungültige Aktion.',405);
    limitAttempts($db,'updates|'.$uid,400,300);
    if ($creating) limitAttempts($db,'create|'.$uid,60,3600);
    $id??=token(16);
    return $db->atomic(function () use ($db,$uid,$user,$method,$creating,$data,$id) {
        $v=$data['item']??[];
        if (!is_array($v)) reject('Turnierdaten fehlen.');
        $removed=[];
        if (!$creating) {
            $old=$db->one('SELECT rev FROM cups WHERE id=? AND owner=?',[$id,$uid]);
            if (!$old) reject('Dieses Turnier ist nicht verfügbar.',404);
            $rev=$method==='DELETE'?($data['rev']??null):($v['rev']??null);
            if ((int)$old['rev']!==(int)$rev) reject('Der Turnierstand hat sich geändert. Bitte neu laden.',409);
            $removed=$db->rows('SELECT header_id AS id FROM cups WHERE id=? AND header_id IS NOT NULL
               UNION SELECT logo_id AS id FROM sponsors WHERE cup_id=? AND logo_id IS NOT NULL',[$id,$id]);
            if ($method==='DELETE') {
                $db->run('DELETE FROM cups WHERE id=? AND owner=? AND rev=?',[$id,$uid,$rev]);
                discardRemovedImages($db,$uid,$removed);
                return ['ok'=>true];
            }
        }
        try {$cup=normalizeTournament($v);}catch(InvalidArgumentException $e){reject($e->getMessage(),422);}
        $sponsors=sponsorRows($db,$v,$uid);
        $header=verifiedImage($db,$uid,$v['header']??null,'header');
        $status=array_column($cup['games'],'status');
        $state=in_array(1,$status,true)?'live':(!in_array(0,$status,true)?'done':(in_array(2,$status,true)?'break':'planned'));
        $summary=array_intersect_key($cup,array_flip(['name','sport','date','time','city','zip','place','count','fields','mode']))+['state'=>$state];
        $cols=[(int)$cup['published'],searchKey($cup['city'],true),$cup['zip'],searchKey($cup['name']),$cup['sport'],$state,
               $cup['date'].'T'.$cup['time'],encoded($summary),encoded($cup),$header,time()];
        if ($creating) {
            $db->run('INSERT INTO cups (id,owner,published,city_key,zip,name_key,sport,state,starts,summary,payload,header_id,changed)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',[$id,$uid,...$cols]);
        } else {
            if (!$db->run('UPDATE cups SET published=?,city_key=?,zip=?,name_key=?,sport=?,state=?,starts=?,summary=?,payload=?,header_id=?,changed=?,rev=rev+1
                 WHERE id=? AND owner=? AND rev=?',[...$cols,$id,$uid,$rev])) reject('Bitte neu laden.',409);
            $db->run('DELETE FROM sponsors WHERE cup_id=?',[$id]);
        }
        foreach ($sponsors as $position=>$sponsor) {
            $db->run('INSERT INTO sponsors (cup_id,position,name,url,logo_id) VALUES (?,?,?,?,?)',[$id,$position,...$sponsor]);
        }
        discardRemovedImages($db,$uid,$removed);
        return cupDetail($db,$id,$user);
    });
}
