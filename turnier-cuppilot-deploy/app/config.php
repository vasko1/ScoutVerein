<?php
declare(strict_types=1);

function appEnv(string $name, string $fallback=''): string {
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
    return appEnv('CUPPILOT_TEST_MAIL_DIR')!==''||(appEnv('CUPPILOT_SMTP_HOST')!==''&&appEnv('CUPPILOT_SMTP_FROM')!=='');
}
function paypalConfigured(): bool {
    return appEnv('CUPPILOT_PAYPAL_CLIENT_ID')!==''&&appEnv('CUPPILOT_PAYPAL_SECRET')!=='';
}
function paypalBaseUrl(): string {
    return strtolower(appEnv('CUPPILOT_PAYPAL_ENV','sandbox'))==='live'
        ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}
