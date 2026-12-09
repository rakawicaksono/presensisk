<?php
function app_config() {
    static $cfg = null;
    if ($cfg === null) {
        $cfg = require __DIR__ . '/config.php';
        // Prefer server environment values, then an optional .env outside the public folder.
        $envFile = dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env';
        $fileEnv = array();
        if (is_file($envFile) && is_readable($envFile)) {
            foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
                $line = trim($line);
                if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) continue;
                list($key, $value) = explode('=', $line, 2);
                $key = trim($key); $value = trim($value);
                if ($key === '' || !preg_match('/^[A-Z][A-Z0-9_]*$/', $key)) continue;
                if (strlen($value) >= 2 && (($value[0] === '"' && substr($value, -1) === '"') || ($value[0] === "'" && substr($value, -1) === "'"))) $value = substr($value, 1, -1);
                $fileEnv[$key] = $value;
            }
        }
        $keys = array('DB_HOST'=>'db_host','DB_NAME'=>'db_name','DB_USER'=>'db_user','DB_PASS'=>'db_pass','SETUP_KEY'=>'setup_key','OFFICE_LAT'=>'office_lat','OFFICE_LNG'=>'office_lng','OFFICE_RADIUS'=>'office_radius','JAM_MASUK'=>'jam_masuk');
        foreach ($keys as $envKey => $configKey) {
            $value = getenv($envKey);
            if ($value === false && array_key_exists($envKey, $fileEnv)) $value = $fileEnv[$envKey];
            if ($value !== false) $cfg[$configKey] = $value;
        }
    }
    return $cfg;
}
function db() {
    static $pdo = null;
    if ($pdo === null) {
        $c = app_config();
        $dsn = 'mysql:host=' . $c['db_host'] . ';dbname=' . $c['db_name'] . ';charset=utf8mb4';
        $pdo = new PDO($dsn, $c['db_user'], $c['db_pass'], array(PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false));
    }
    return $pdo;
}
