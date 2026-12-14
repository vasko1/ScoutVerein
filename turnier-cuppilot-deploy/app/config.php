<?php
declare(strict_types=1);

function appConfigValues(string $storageDir): array {
    static $cache=[];
    if (isset($cache[$storageDir])) return $cache[$storageDir];
    $path=installationConfigPath($storageDir);
    if (!is_file($path)) return $cache[$storageDir]=[];
    $loaded=require $path;
    if (!is_array($loaded)) throw new RuntimeException('Installationskonfiguration ist ungültig.');
    return $cache[$storageDir]=$loaded;
}
function setAppConfig(array $config): void {
    $GLOBALS['CUP_CONFIG']=$config;
}
function currentConfig(): array {
    return is_array($GLOBALS['CUP_CONFIG']??null)?$GLOBALS['CUP_CONFIG']:[];
}
function appEnv(string $name,string $fallback=''): string {
    $config=currentConfig();
    if (array_key_exists($name,$config)) {
        $value=$config[$name];
        if (is_bool($value)) return $value?'1':'0';
        if (is_scalar($value)) {
            $text=(string)$value;
            if ($text!=='') return $text;
        }
    }
    $value=getenv($name);
    return is_string($value)&&$value!==''?$value:$fallback;
}
function appUrl(): string {
    $configured=rtrim(appEnv('CUPPILOT_PUBLIC_URL'),'/');
    if ($configured!=='') return $configured;
    $host=preg_replace('/[^a-z0-9.:\[\]-]/i','',$_SERVER['HTTP_HOST']??'localhost');
    return (isHttps()?'https://':'http://').$host.rtrim(dirname($_SERVER['SCRIPT_NAME']??'/'),'/');
}
function smtpConfigured(): bool {
    return appEnv('CUPPILOT_TEST_MAIL_DIR')!=='' || (appEnv('CUPPILOT_SMTP_HOST')!=='' && appEnv('CUPPILOT_SMTP_FROM')!=='');
}
function paypalConfigured(): bool {
    return appEnv('CUPPILOT_PAYPAL_CLIENT_ID')!=='' && appEnv('CUPPILOT_PAYPAL_SECRET')!=='';
}
function paypalBaseUrl(): string {
    return strtolower(appEnv('CUPPILOT_PAYPAL_ENV','sandbox'))==='live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}
