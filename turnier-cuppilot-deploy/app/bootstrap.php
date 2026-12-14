<?php
declare(strict_types=1);

final class ClientFault extends RuntimeException {}

function reject(string $message, int $status=400): never { throw new ClientFault($message,$status); }
function encoded(mixed $value): string {
    return json_encode($value,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
}
function sendJson(array $value, int $status=200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo encoded($value);
    exit;
}
function jsonBody(): array {
    if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json') reject('Ungültiger Inhaltstyp.',415);
    $raw=file_get_contents('php://input',false,null,0,320001);
    if ($raw===false || strlen($raw)>320000) reject('Eingabe zu groß.',413);
    try { $value=json_decode($raw,true,32,JSON_THROW_ON_ERROR); }
    catch (JsonException) { reject('Die Eingabe ist ungültig.'); }
    if (!is_array($value)) reject('Die Eingabe ist ungültig.');
    return $value;
}
function inputText(mixed $value): string { return is_string($value)?$value:''; }
function token(int $length=32): string { return bin2hex(random_bytes($length)); }
function securityHeaders(): void {
    header_remove('X-Powered-By');
    header('Cache-Control: no-store, private');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: no-referrer');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
}
function isHttps(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off') || getenv('CUPPILOT_HTTPS')==='1';
}
function localPreview(): bool {
    return in_array($_SERVER['REMOTE_ADDR']??'',['::1','127.0.0.1'],true)
        && preg_match('/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/iD',$_SERVER['HTTP_HOST']??'')===1;
}
function privateDir(): string {
    $path=getenv('CUPPILOT_DATA_DIR')?:dirname(__DIR__).'/storage';
    if (!is_dir($path) && !@mkdir($path,0700,true) && !is_dir($path)) throw new RuntimeException('Storage directory');
    $dir=realpath($path);
    if (!$dir || !is_writable($dir)) throw new RuntimeException('Storage directory not writable');
    @chmod($dir,0700);
    @file_put_contents($dir.'/.htaccess',"Require all denied\n",LOCK_EX);
    @file_put_contents($dir.'/index.html',"",LOCK_EX);
    return $dir;
}
function installationConfigPath(string $dir): string {
    return $dir.'/install-config.php';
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

final class CupStore {
    private PDO $pdo;

    public function __construct(array $config) {
        $host=trim((string)($config['CUPPILOT_DB_HOST']??''));
        $database=trim((string)($config['CUPPILOT_DB_NAME']??''));
        $user=(string)($config['CUPPILOT_DB_USER']??'');
        $password=(string)($config['CUPPILOT_DB_PASSWORD']??'');
        $port=(int)($config['CUPPILOT_DB_PORT']??3306);
        if ($host==='' || $database==='' || $user==='' || !preg_match('/^[A-Za-z0-9_.-]+$/D',$database)) {
            throw new RuntimeException('MySQL-Konfiguration unvollständig.');
        }
        $this->pdo=new PDO("mysql:host=$host;port=$port;dbname=$database;charset=utf8mb4",$user,$password,[
            PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES=>false,
        ]);
        $this->pdo->exec("SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci");
    }
    private static function bind(PDOStatement $stmt,array $args): void {
        foreach (array_values($args) as $index=>$arg) {
            $type=match (true) {
                is_int($arg)=>PDO::PARAM_INT,
                is_bool($arg)=>PDO::PARAM_BOOL,
                $arg===null=>PDO::PARAM_NULL,
                default=>PDO::PARAM_STR,
            };
            $stmt->bindValue($index+1,$arg,$type);
        }
    }
    public function one(string $sql,array $args=[]): ?array {
        $stmt=$this->pdo->prepare($sql);
        self::bind($stmt,$args);
        $stmt->execute();
        $row=$stmt->fetch();
        return $row===false?null:$row;
    }
    public function rows(string $sql,array $args=[]): array {
        $stmt=$this->pdo->prepare($sql);
        self::bind($stmt,$args);
        $stmt->execute();
        return $stmt->fetchAll();
    }
    public function run(string $sql,array $args=[]): int {
        $stmt=$this->pdo->prepare($sql);
        self::bind($stmt,$args);
        $stmt->execute();
        return $stmt->rowCount();
    }
    public function querySingle(string $sql,array $args=[]): mixed {
        $stmt=$this->pdo->prepare($sql);
        self::bind($stmt,$args);
        $stmt->execute();
        $value=$stmt->fetchColumn();
        return $value===false?null:$value;
    }
    public function lastInsertRowID(): int {
        return (int)$this->pdo->lastInsertId();
    }
    public function insertBlob(string $sql,array $values,mixed $blob): int {
        $stmt=$this->pdo->prepare($sql);
        $position=1;
        foreach ($values as $value) {
            $type=is_int($value)?PDO::PARAM_INT:PDO::PARAM_STR;
            $stmt->bindValue($position++,$value,$type);
        }
        $stmt->bindValue($position,$blob,PDO::PARAM_LOB);
        $stmt->execute();
        return $stmt->rowCount();
    }
    public function atomic(callable $fn,bool $readOnly=false): mixed {
        $this->pdo->beginTransaction();
        try {
            $result=$fn();
            $this->pdo->commit();
            return $result;
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            throw $e;
        }
    }
}
