<?php
declare(strict_types=1);

function smtpSend(string $to,string $subject,string $body): void {
    $testDir=appEnv('CUPPILOT_TEST_MAIL_DIR');
    if ($testDir!=='') {
        if (!is_dir($testDir)&&!@mkdir($testDir,0700,true)&&!is_dir($testDir)) throw new RuntimeException('Test mail directory');
        if (file_put_contents($testDir.'/'.bin2hex(random_bytes(8)).'.eml',"To: $to\nSubject: $subject\n\n$body",LOCK_EX)===false)
            throw new RuntimeException('Test mail write');
        return;
    }
    $host=appEnv('CUPPILOT_SMTP_HOST');
    $port=(int)appEnv('CUPPILOT_SMTP_PORT','587');
    $user=appEnv('CUPPILOT_SMTP_USER');
    $pass=appEnv('CUPPILOT_SMTP_PASSWORD');
    $from=appEnv('CUPPILOT_SMTP_FROM');
    $secure=strtolower(appEnv('CUPPILOT_SMTP_ENCRYPTION','tls'));
    if ($host===''||$from===''||!filter_var($to,FILTER_VALIDATE_EMAIL)) throw new RuntimeException('SMTP config');
    $remote=$secure==='ssl'?'ssl://'.$host:$host;
    $socket=@stream_socket_client($remote.':'.$port,$errno,$error,15,STREAM_CLIENT_CONNECT);
    if (!$socket) throw new RuntimeException('SMTP connection '.$error);
    stream_set_timeout($socket,15);
    $read=static function() use ($socket): string {
        $lines='';
        do {
            $line=fgets($socket,2048);
            if ($line===false) throw new RuntimeException('SMTP read');
            $lines.=$line;
        } while (isset($line[3])&&$line[3]==='-');
        if (!preg_match('/^[1-5][0-9]{2}/',$lines)) throw new RuntimeException('SMTP response');
        return $lines;
    };
    $write=static function(string $line) use ($socket,$read): void {
        if (fwrite($socket,$line."\r\n")===false) throw new RuntimeException('SMTP write');
        $response=$read();
        $code=(int)substr($response,0,3);
        if ($code>=400) throw new RuntimeException('SMTP rejected command');
    };
    try {
        $read();$write('EHLO '.preg_replace('/[^A-Za-z0-9.-]/','',parse_url(appUrl(),PHP_URL_HOST)?:'localhost'));
        if ($secure==='tls') {
            if (fwrite($socket,"STARTTLS\r\n")===false) throw new RuntimeException('SMTP write');
            if ((int)substr($read(),0,3)!==220||!stream_socket_enable_crypto($socket,true,STREAM_CRYPTO_METHOD_TLS_CLIENT))
                throw new RuntimeException('SMTP TLS');
            $write('EHLO localhost');
        }
        if ($user!=='') {
            $write('AUTH LOGIN');$write(base64_encode($user));$write(base64_encode($pass));
        }
        $write('MAIL FROM:<'.$from.'>');
        $write('RCPT TO:<'.$to.'>');
        $write('DATA');
        $safeSubject=preg_replace('/[\r\n]+/',' ',$subject);
        $headers="From: CupPilot <".$from.">\r\nTo: <".$to.">\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n";
        $message="Subject: ".$safeSubject."\r\n".$headers."\r\n".preg_replace("/\r?\n/", "\r\n", $body)."\r\n.\r\n";
        if (fwrite($socket,$message)===false) throw new RuntimeException('SMTP write');
        if ((int)substr($read(),0,3)>=400) throw new RuntimeException('SMTP rejected message');
        fwrite($socket,"QUIT\r\n");
    } finally {
        fclose($socket);
    }
}
function sendVerificationMail(CupStore $db,int $id,string $email,string $name,string $locale): ?string {
    if (!smtpConfigured()) reject('Die E-Mail-Bestätigung ist auf diesem Server noch nicht eingerichtet.',503);
    $token=token(32);$now=time();
    $db->run('DELETE FROM email_verifications WHERE user_id=?',[$id]);
    $db->run('INSERT INTO email_verifications(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)',
        [hash('sha256',$token),$id,$now+86400,$now]);
    $link=appUrl().'/?verify='.rawurlencode($token);
    $subject='CupPilot – E-Mail-Adresse bestätigen';
    $body="Hallo $name,\n\nBitte bestätige deine E-Mail-Adresse:\n$link\n\nDer Link ist 24 Stunden gültig.\n\nCupPilot";
    try { smtpSend($email,$subject,$body); }
    catch (Throwable $e) {
        error_log('CupPilot SMTP '.get_class($e));
        throw new RuntimeException('Mail delivery',0,$e);
    }
    return appEnv('CUPPILOT_TEST_MAIL_DIR')!==''?$token:null;
}
