<?php
declare(strict_types=1);

final class ClientFault extends RuntimeException {}
function reject(string $message, int $status=400): never { throw new ClientFault($message,$status); }
function encoded(mixed $value): string {
    return json_encode($value,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
}
function sendJson(array $value, int $status=200): never {
    $out=encoded($value);
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo $out;
    exit;
}
function jsonBody(): array {
    if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json') {
        reject('Ungültiger Inhaltstyp.',415);
    }
    $raw=file_get_contents('php://input',false,null,0,320001);
    if ($raw===false || strlen($raw)>320000) reject('Eingabe zu groß.',413);
    try { $value=json_decode($raw,true,32,JSON_THROW_ON_ERROR); }
    catch (JsonException $e) { reject('Die Eingabe ist ungültig.'); }
    if (!is_array($value)) reject('Die Eingabe ist ungültig.');
    return $value;
}
function inputText(mixed $v): string {
    return is_string($v) ? $v : '';
}
function token(int $length=32): string {return bin2hex(random_bytes($length));}
function securityHeaders(): void {
    header_remove('X-Powered-By');
    header('Cache-Control: no-store, private');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: no-referrer');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
    header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
}
function isHttps(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off') || getenv('CUPPILOT_HTTPS')==='1';
}
function localPreview(): bool {
    return in_array($_SERVER['REMOTE_ADDR']??'',['::1','127.0.0.1'],true)
        && preg_match('/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/iD',$_SERVER['HTTP_HOST']??'')===1;
}
function setupSession(string $dir): void {
    if (!isHttps() && !localPreview()) reject('CupPilot benötigt eine HTTPS-Verbindung.',403);
    $sessions=$dir.'/sessions';
    if (!is_dir($sessions) && !@mkdir($sessions,0700,true) && !is_dir($sessions)) throw new RuntimeException('Session storage');
    ini_set('session.use_strict_mode','1');
    ini_set('session.use_cookies','1');
    ini_set('session.use_only_cookies','1');
    ini_set('session.use_trans_sid','0');
    ini_set('session.gc_maxlifetime','43200');
    session_save_path($sessions);
    session_name(isHttps()?'__Host-CupPilot':'CupPilotDev');
    session_set_cookie_params(['lifetime'=>0,'path'=>'/','domain'=>'','secure'=>isHttps(),'httponly'=>true,'samesite'=>'Lax']);
    if (!session_start()) throw new RuntimeException('Session start');
    $now=time();
    if (isset($_SESSION['uid']) && ($now-($_SESSION['last']??0)>3600 || $now-($_SESSION['since']??0)>43200)) resetSession();
    if (isset($_SESSION['challenge']) && $_SESSION['challenge']['expires']<$now) unset($_SESSION['challenge']);
    $_SESSION['csrf']??=token();
}
function resetSession(): void {
    $_SESSION=[];
    if (!session_regenerate_id(true)) throw new RuntimeException('Session rotation');
    $_SESSION['csrf']=token();
}
function checkWrite(): void {
    $sent=$_SERVER['HTTP_X_CSRF_TOKEN']??'';
    $origin=$_SERVER['HTTP_ORIGIN']??'';
    $own=(isHttps()?'https://':'http://').($_SERVER['HTTP_HOST']??'');
    if (!hash_equals($_SESSION['csrf'],$sent) || ($origin!=='' && strcasecmp($origin,$own)!==0)
            || ($_SERVER['HTTP_SEC_FETCH_SITE']??'')==='cross-site') {
        reject('Die Sitzung hat sich geändert. Bitte lade die Seite neu.',403);
    }
    $_SESSION['last']=time();
}
function privateDir(): string {
    $path=getenv('CUPPILOT_DATA_DIR')?:dirname(__DIR__).'/storage';
    if (!is_dir($path) && !@mkdir($path,0700,true) && !is_dir($path)) throw new RuntimeException('Storage directory');
    $dir=realpath($path);
    $public=realpath($_SERVER['DOCUMENT_ROOT']??dirname(__DIR__).'/public');
    if (!$dir || !$public) {
        throw new RuntimeException('Storage must be outside document root');
    }
    if (str_starts_with($dir.'/',rtrim($public,'/').'/')) {
        // Shared hosting fallback: protect the storage directory with local deny rules.
        @file_put_contents($dir.'/.htaccess',"Require all denied\n",LOCK_EX);
        @file_put_contents($dir.'/index.html',"",LOCK_EX);
    }
    return $dir;
}
function appKey(string $dir): string {
    $path=$dir.'/master.key';
    $lock=fopen($dir.'/.init','c');
    if (!$lock || !flock($lock,LOCK_EX)) throw new RuntimeException('Storage lock');
    try {
        if (!is_file($path)) {
            if (is_file($dir.'/cuppilot.sqlite') && filesize($dir.'/cuppilot.sqlite')>0)
                throw new RuntimeException('Restore master.key from backup');
            if (file_put_contents($path,random_bytes(32),LOCK_EX)!==32) throw new RuntimeException('Key storage');
            @chmod($path,0600);
        }
        $key=file_get_contents($path);
        if (!is_string($key) || strlen($key)!==32) throw new RuntimeException('Invalid master.key');
        $target=$dir.'/cuppilot.sqlite';
        $template=__DIR__.'/vorlage.sqlite';
        // Install atomically under the same lock as the key. An existing DB is never replaced.
        if (!is_file($target) && is_file($template)) {
            $tmp=$dir.'/.initial-'.token(8);
            if (!copy($template,$tmp)||!chmod($tmp,0600)||!rename($tmp,$target)) {
                @unlink($tmp);
                throw new RuntimeException('Cannot initialize SQLite');
            }
        }
        return $key;
    } finally {flock($lock,LOCK_UN);fclose($lock);}
}
final class CupStore extends SQLite3 {
    public function __construct(string $file) {
        parent::__construct($file);
        $this->enableExceptions(true);
        $this->busyTimeout(6000);
        $this->exec('PRAGMA foreign_keys=ON');
        $version=(int)$this->querySingle('PRAGMA user_version');
        if ($version===0) {
            $this->exec('PRAGMA journal_mode=WAL');
            $this->atomic(fn()=> $this->exec(file_get_contents(__DIR__.'/schema.sql')));
        } elseif ($version<2) {
            $this->exec('PRAGMA journal_mode=WAL');
            $this->atomic(fn()=> $this->migrateV2());
        }
    }
    private function migrateV2(): void {
        $columns=[];
        foreach ($this->rows("PRAGMA table_info(users)") as $row) $columns[$row['name']]=true;
        $add=[
            'email'=>"TEXT NOT NULL DEFAULT ''",'full_name'=>"TEXT NOT NULL DEFAULT ''",
            'street'=>"TEXT NOT NULL DEFAULT ''",'postal_code'=>"TEXT NOT NULL DEFAULT ''",
            'city'=>"TEXT NOT NULL DEFAULT ''",'country'=>"TEXT NOT NULL DEFAULT ''",
            'locale'=>"TEXT NOT NULL DEFAULT 'de'",'email_verified'=>"INTEGER NOT NULL DEFAULT 1",
            'role'=>"TEXT NOT NULL DEFAULT 'user'",'disabled'=>"INTEGER NOT NULL DEFAULT 0",
        ];
        foreach ($add as $name=>$definition) if (!isset($columns[$name])) $this->exec("ALTER TABLE users ADD COLUMN $name $definition");
        $this->exec("CREATE TABLE IF NOT EXISTS email_verifications (token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL)");
        $this->exec("CREATE TABLE IF NOT EXISTS subscription_plans (id TEXT PRIMARY KEY,name TEXT NOT NULL,price TEXT NOT NULL,currency TEXT NOT NULL,interval_unit TEXT NOT NULL CHECK(interval_unit IN ('MONTH','YEAR')),paypal_plan_id TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL)");
        $this->exec("CREATE TABLE IF NOT EXISTS user_subscriptions (id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,plan_id TEXT NOT NULL REFERENCES subscription_plans(id),provider_id TEXT NOT NULL UNIQUE,status TEXT NOT NULL,started_at INTEGER,updated_at INTEGER NOT NULL)");
        $this->exec("CREATE TABLE IF NOT EXISTS donations (id TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,provider_id TEXT NOT NULL UNIQUE,amount TEXT NOT NULL,currency TEXT NOT NULL,status TEXT NOT NULL,created_at INTEGER NOT NULL,completed_at INTEGER)");
        $this->exec("CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY,value TEXT NOT NULL)");
        $this->exec("CREATE INDEX IF NOT EXISTS email_verification_user ON email_verifications(user_id)");
        $this->exec("CREATE INDEX IF NOT EXISTS subscriptions_user ON user_subscriptions(user_id,updated_at)");
        $this->exec("CREATE INDEX IF NOT EXISTS donations_user ON donations(user_id,created_at)");
        $this->exec("CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email) WHERE email<>''");
        $this->exec("UPDATE users SET role='admin' WHERE id=(SELECT MIN(id) FROM users) AND NOT EXISTS (SELECT 1 FROM users WHERE role='admin')");
        $this->exec('PRAGMA user_version=2');
    }
    private function prepared(string $sql,array $args): SQLite3Result {
        $stmt=$this->prepare($sql);
        foreach (array_values($args) as $i=>$arg) {
            $type=match(true){$arg===null=>SQLITE3_NULL,is_int($arg)=>SQLITE3_INTEGER,default=>SQLITE3_TEXT};
            $stmt->bindValue($i+1,$arg,$type);
        }
        return $stmt->execute();
    }
    public function one(string $sql,array $args=[]): ?array {
        $r=$this->prepared($sql,$args);
        $row=$r->fetchArray(SQLITE3_ASSOC);
        $r->finalize();
        return $row?:null;
    }
    public function rows(string $sql,array $args=[]): array {
        $r=$this->prepared($sql,$args);$rows=[];
        while ($row=$r->fetchArray(SQLITE3_ASSOC)) $rows[]=$row;
        $r->finalize();
        return $rows;
    }
    public function run(string $sql,array $args=[]): int {
        $this->prepared($sql,$args)->finalize();
        return $this->changes();
    }
    public function atomic(callable $fn,bool $readOnly=false): mixed {
        $this->exec($readOnly?'BEGIN':'BEGIN IMMEDIATE');
        try { $res=$fn();$this->exec('COMMIT');return $res; }
        catch(Throwable $e){$this->exec('ROLLBACK');throw $e;}
    }
}
