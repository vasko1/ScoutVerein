<?php
declare(strict_types=1);

function mediaPath(?string $id): string {return $id!==null?'index.php?media='.$id:'';}
function verifiedImage(CupStore $db,int $uid,mixed $path,string $kind): ?string {
    if ($path===null||$path==='') return null;
    if (!is_string($path)||!preg_match('/^index\.php\?media=([a-f0-9]{32})$/D',$path,$m)||
        !$db->one('SELECT id FROM media WHERE id=? AND owner=? AND kind=?',[$m[1],$uid,$kind])) {
        reject('Dieses Bild ist nicht verfügbar. Bitte lade es erneut hoch.',422);
    }
    return $m[1];
}
function serveImage(CupStore $db,?array $u,string $id): never {
    $record=$db->one('SELECT m.mime, m.bytes FROM media m WHERE m.id=? AND (m.owner=?
        OR EXISTS(SELECT 1 FROM cups WHERE header_id=m.id AND published=1)
        OR EXISTS(SELECT 1 FROM sponsors s JOIN cups c ON c.id=s.cup_id WHERE s.logo_id=m.id AND c.published=1))',[$id,$u['id']??0]);
    if (!$record) reject('Bild nicht verfügbar.',404);
    header('Content-Type: '.$record['mime']);
    header('Cross-Origin-Resource-Policy: same-origin');
    header('Content-Length: '.strlen($record['bytes']));
    echo $record['bytes'];exit;
}
function uploadImage(CupStore $db,int $uid): array {
    limitAttempts($db,'images|'.$uid,70,600);
    $kind=inputText($_POST['kind']??'');
    $file=$_FILES['image']??null;
    if (!in_array($kind,['header','logo'],true)||!$file||$file['error']!==UPLOAD_ERR_OK||
        !is_string($file['tmp_name'])||!is_uploaded_file($file['tmp_name'])||$file['size']>2000000) {
        reject('Bitte ein Bild mit höchstens 2 MB übertragen.',413);
    }
    $raw=file_get_contents($file['tmp_name']);
    $info=@getimagesizefromstring($raw);
    $limit=$kind==='header'?[1920,1080]:[520,260];
    if (!$info || !in_array($info[2],[IMAGETYPE_JPEG,IMAGETYPE_PNG,IMAGETYPE_WEBP],true)||
        $info[0]<1||$info[1]<1||$info[0]>$limit[0]||$info[1]>$limit[1]) {
        reject('Das Bild hat ein ungültiges Format oder ist zu groß.',422);
    }
    $img=@imagecreatefromstring($raw);
    if (!$img) reject('Das Bild kann nicht gelesen werden.',422);
    $jpg=$kind==='header';
    if (!$jpg) {imagealphablending($img,false);imagesavealpha($img,true);}
    ob_start();
    $ok=$jpg?imagejpeg($img,null,89):imagepng($img,null,6);
    $bytes=ob_get_clean();
    if (!$ok||!$bytes||strlen($bytes)>=2000000) reject('Bitte ein kleineres Bild verwenden.',422);
    return $db->atomic(function () use ($db,$uid,$bytes,$kind,$jpg) {
        removeUnused($db,$uid,time()-3600);
        $size=$db->one('SELECT COALESCE(SUM(length(bytes)),0) AS size FROM media WHERE owner=?',[$uid]);
        if ($size['size']+strlen($bytes)>100*1024*1024) reject('Der Bildspeicher für dieses Konto ist voll.',413);
        $id=token(16);
        $stmt=$db->prepare('INSERT INTO media (id,owner,kind,mime,bytes,created_at) VALUES (?,?,?,?,?,?)');
        $stmt->bindValue(1,$id,SQLITE3_TEXT);
        $stmt->bindValue(2,$uid,SQLITE3_INTEGER);
        $stmt->bindValue(3,$kind,SQLITE3_TEXT);
        $stmt->bindValue(4,$jpg?'image/jpeg':'image/png',SQLITE3_TEXT);
        $stmt->bindValue(5,$bytes,SQLITE3_BLOB);
        $stmt->bindValue(6,time(),SQLITE3_INTEGER);
        $stmt->execute()->finalize();
        return ['path'=>mediaPath($id)];
    });
}
function removeUnused(CupStore $db,int $uid,int $before): void {
    $db->run('DELETE FROM media WHERE owner=? AND created_at<?
       AND NOT EXISTS(SELECT 1 FROM cups WHERE header_id=media.id)
       AND NOT EXISTS(SELECT 1 FROM sponsors WHERE logo_id=media.id)',[$uid,$before]);
}
function sponsorRows(CupStore $db,array $v,int $uid): array {
    $rows=$v['sponsors']??[];
    if (!is_array($rows)||!array_is_list($rows)||count($rows)>12) reject('Bis zu 12 Sponsoren sind möglich.');
    $clean=[];
    foreach ($rows as $s) {
        if (!is_array($s)) reject('Ungültiger Sponsor.');
        $name=trim(inputText($s['name']??''));
        $url=inputText($s['url']??'');
        if ($name===''||mb_strlen($name)>64||preg_match('/[\x00-\x1f\x7f]/',$name)) reject('Bitte einen Sponsorennamen mit maximal 64 Zeichen eintragen.');
        if ($url!=='' && (strlen($url)>500 || !filter_var($url,FILTER_VALIDATE_URL) ||
            parse_url($url,PHP_URL_SCHEME)!=='https'||parse_url($url,PHP_URL_USER)!==null||parse_url($url,PHP_URL_PASS)!==null||
            str_contains($url,'\\'))) reject('Bitte eine gültige HTTPS-Adresse ohne Zugangsdaten eintragen.');
        $clean[]=[$name,$url,verifiedImage($db,$uid,$s['logo']??null,'logo')];
    }
    return $clean;
}

function discardRemovedImages(CupStore $db,int $uid,array $images): void {
    // A duplicated cup may still be using the same image.
    foreach ($images as $image) {
        $db->run('DELETE FROM media WHERE owner=? AND id=?
           AND NOT EXISTS(SELECT 1 FROM cups WHERE header_id=media.id)
           AND NOT EXISTS(SELECT 1 FROM sponsors WHERE logo_id=media.id)',[$uid,$image['id']]);
    }
}
