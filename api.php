<?php
require_once __DIR__ . '/db.php';
date_default_timezone_set('Asia/Jakarta');
header('Cache-Control: no-store, max-age=0');
$origin = isset($_SERVER['HTTP_ORIGIN']) ? (string)$_SERVER['HTTP_ORIGIN'] : '';
if (preg_match('#^(capacitor://localhost|ionic://localhost|https?://localhost(?::\d+)?)$#i', $origin)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
}
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function json_out($data, $status) {
    http_response_code($status); header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit;
}
function fail($message, $status) { json_out(array('error' => $message), $status); }
function body_json() { $v = json_decode(file_get_contents('php://input'), true); return is_array($v) ? $v : array(); }
function request_header($name) {
    if (strtolower($name) === 'authorization') {
        if (!empty($_SERVER['HTTP_AUTHORIZATION'])) return $_SERVER['HTTP_AUTHORIZATION'];
        if (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) return $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    $headers = function_exists('getallheaders') ? getallheaders() : array();
    foreach ($headers as $key => $value) if (strtolower($key) === strtolower($name)) return $value;
    return '';
}
function current_user($required) {
    $header = request_header('Authorization');
    if (!preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $header, $m)) { if ($required) fail('Belum login', 401); return null; }
    $q = db()->prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.created_at>=DATE_SUB(NOW(), INTERVAL 30 DAY)'); $q->execute(array($m[1])); $u = $q->fetch();
    if ($u) {
        if (!in_array($u['role'], array('admin','peserta','mentor'), true)) $u = null;
        if ($u && $u['role'] === 'admin') {
            $firstAdmin = (int)db()->query("SELECT COALESCE(MIN(id),0) FROM users WHERE role='admin'")->fetchColumn();
            if ((int)$u['id'] !== $firstAdmin) $u = null;
        }
        if ($u && $u['role'] === 'mentor') {
            $q = db()->prepare('SELECT id FROM mentors WHERE user_id=?'); $q->execute(array($u['id']));
            $profile = $q->fetchColumn();
            if (!$profile) $u = null;
            else $u['mentor_profile_id'] = (int)$profile;
        }
    }
    if (!$u && $required) fail('Sesi tidak valid, silakan masuk lagi', 401);
    return $u ?: null;
}
function require_role($u, $roles) { if (!in_array($u['role'], $roles, true)) fail('Tidak punya akses', 403); }
function date_time_wib() { return array('tgl' => date('Y-m-d'), 'jam' => date('H:i:s')); }
function libur_map() { $map = array(); foreach (db()->query('SELECT tgl,ket FROM libur')->fetchAll() as $r) $map[$r['tgl']] = $r['ket']; return $map; }
function cuti_bersama($value) { return (bool)preg_match('/^cuti(?:\s|$)/i', (string)$value); }
function workdays($month, $holidays) {
    $start = DateTime::createFromFormat('!Y-m-d', $month . '-01');
    if (!$start) return array();
    $days = array(); $end = clone $start; $end->modify('last day of this month');
    while ($start <= $end) {
        $d = $start->format('Y-m-d'); $weekday = (int)$start->format('N');
        if ($weekday < 6 && (!isset($holidays[$d]) || cuti_bersama($holidays[$d]))) $days[] = $d;
        $start->modify('+1 day');
    }
    return $days;
}
function coordinates($lat, $lng) {
    if (!is_numeric($lat) || !is_numeric($lng)) return null;
    $lat = (float)$lat; $lng = (float)$lng;
    if (abs($lat) > 90 || abs($lng) > 180) return null;
    return array($lat, $lng);
}
function distance_meters($a, $b) {
    $rad = M_PI / 180; $dlat = ($b[0] - $a[0]) * $rad; $dlng = ($b[1] - $a[1]) * $rad;
    $h = sin($dlat / 2) * sin($dlat / 2) + cos($a[0] * $rad) * cos($b[0] * $rad) * sin($dlng / 2) * sin($dlng / 2);
    return 6371000 * 2 * atan2(sqrt(min(1, max(0, $h))), sqrt(1 - min(1, max(0, $h))));
}
function save_photo($data) {
    if (!preg_match('#^data:image/jpeg;base64,([A-Za-z0-9+/=]+)$#', (string)$data, $m) || strlen($m[1]) > 600000) return null;
    $bytes = base64_decode($m[1], true); if ($bytes === false) return null;
    $dir = __DIR__ . '/uploads'; if (!is_dir($dir) && !mkdir($dir, 0755, true)) return null;
    $name = bin2hex(random_bytes(12)) . '.jpg';
    if (file_put_contents($dir . '/' . $name, $bytes) === false) return null;
    return '/uploads/' . $name;
}
function save_attachment($data, $originalName) {
    if (!preg_match('#^data:(image/(?:jpeg|png|webp)|application/pdf);base64,([A-Za-z0-9+/=]+)$#', (string)$data, $m) || strlen($m[2]) > 7000000) return null;
    $bytes = base64_decode($m[2], true);
    if ($bytes === false || strlen($bytes) > 5 * 1024 * 1024) return null;
    $mime = strtolower($m[1]);
    $valid = ($mime === 'image/jpeg' && substr($bytes, 0, 3) === "\xFF\xD8\xFF")
        || ($mime === 'image/png' && substr($bytes, 0, 8) === "\x89PNG\r\n\x1A\n")
        || ($mime === 'image/webp' && substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP')
        || ($mime === 'application/pdf' && strpos($bytes, '%PDF-') === 0);
    if (!$valid) return null;
    $extensions = array('image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp','application/pdf'=>'pdf');
    $dir = __DIR__ . '/uploads';
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) return false;
    $name = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
    if (file_put_contents($dir . '/' . $name, $bytes) === false) return false;
    $originalName = basename(str_replace('\\', '/', (string)$originalName));
    $originalName = preg_replace('/[^\pL\pN._ -]/u', '_', $originalName);
    $originalName = trim(substr((string)$originalName, 0, 180));
    if ($originalName === '') $originalName = 'Lampiran.' . $extensions[$mime];
    return array('path'=>'/uploads/' . $name, 'name'=>$originalName);
}
function ensure_attachment_columns() {
    $pdo=db();
    $columns=$pdo->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='absen'")->fetchAll(PDO::FETCH_COLUMN);
    foreach(array('lampiran'=>'VARCHAR(255) DEFAULT NULL','lampiran_nama'=>'VARCHAR(255) DEFAULT NULL') as $name=>$definition) {
        if (in_array($name,$columns,true)) continue;
        try { $pdo->exec('ALTER TABLE absen ADD COLUMN '.$name.' '.$definition); }
        catch(PDOException $e) {
            $check=$pdo->prepare("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='absen' AND COLUMN_NAME=?");
            $check->execute(array($name));
            if (!(int)$check->fetchColumn()) {
                error_log('Presensi attachment schema: '.$e->getMessage());
                fail('Database lampiran belum siap. Jalankan setup.php satu kali, lalu coba lagi.',503);
            }
        }
    }
}
function ensure_approval_column() {
    $pdo=db();
    $q=$pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='approval_status'");
    if ((int)$q->fetchColumn()) return;
    try { $pdo->exec('ALTER TABLE users ADD COLUMN approval_status TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER password_hash'); }
    catch(PDOException $e) {
        $q=$pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='approval_status'");
        if (!(int)$q->fetchColumn()) {
            error_log('Presensi registration approval schema: '.$e->getMessage());
            fail('Database belum siap untuk persetujuan pendaftaran. Hubungi administrator.',503);
        }
    }
}
function ensure_mentor_login_schema() {
    $pdo = db();
    $roleType = $pdo->query("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='role'")->fetchColumn();
    if (is_string($roleType) && strpos($roleType, "'mentor'") === false) $pdo->exec("ALTER TABLE users MODIFY role ENUM('peserta','admin','mentor') NOT NULL");
    $columns = $pdo->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mentors'")->fetchAll(PDO::FETCH_COLUMN);
    if (!in_array('user_id', $columns, true)) $pdo->exec('ALTER TABLE mentors ADD COLUMN user_id INT UNSIGNED DEFAULT NULL');
    $hasIndex = (int)$pdo->query("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mentors' AND INDEX_NAME='uq_mentors_user'")->fetchColumn();
    if (!$hasIndex) $pdo->exec('ALTER TABLE mentors ADD UNIQUE KEY uq_mentors_user (user_id)');
    // Keep legacy mentor credentials and connect each old account to its mentor profile.
    $pdo->exec("UPDATE mentors m JOIN users u ON u.id=m.id AND u.role='mentor' SET m.user_id=u.id WHERE m.user_id IS NULL");
    $pdo->exec("INSERT INTO mentors(nama,created,user_id) SELECT u.nama,u.created,u.id FROM users u LEFT JOIN mentors m ON m.user_id=u.id WHERE u.role='mentor' AND m.id IS NULL");
}
function ensure_role_username_index() {
    $pdo=db();
    $indexes=$pdo->query("SELECT INDEX_NAME,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',') AS index_columns FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND NON_UNIQUE=0 GROUP BY INDEX_NAME")->fetchAll();
    $hasRoleIndex=false; $legacyIndexes=array();
    foreach($indexes as $index){
        if($index['index_columns']==='username,role')$hasRoleIndex=true;
        if($index['index_columns']==='username')$legacyIndexes[]=$index['INDEX_NAME'];
    }
    try {
        foreach($legacyIndexes as $name){$safeName=str_replace('`','``',$name);$pdo->exec('ALTER TABLE users DROP INDEX `'.$safeName.'`');}
        if(!$hasRoleIndex)$pdo->exec('ALTER TABLE users ADD UNIQUE KEY uq_users_username_role (username,role)');
    } catch(PDOException $e) {
        $check=$pdo->query("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND NON_UNIQUE=0 GROUP BY INDEX_NAME HAVING GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',')='username,role'");
        if(!$check->fetchColumn()){
            error_log('Presensi role username schema: '.$e->getMessage());
            fail('Database login belum diperbarui. Jalankan setup.php satu kali, lalu coba lagi.',503);
        }
    }
}
function ensure_login_attempt_table() {
    $pdo=db();
    $q=$pdo->query("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='login_attempts'");
    if (!(int)$q->fetchColumn()) $pdo->exec("CREATE TABLE login_attempts (attempt_key CHAR(64) NOT NULL PRIMARY KEY, failures TINYINT UNSIGNED NOT NULL DEFAULT 0, window_started DATETIME NOT NULL, locked_until DATETIME DEFAULT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}
function ensure_feature_schema() {
    $pdo=db();
    $columns=$pdo->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'")->fetchAll(PDO::FETCH_COLUMN);
    foreach(array('tanggal_mulai'=>'DATE DEFAULT NULL AFTER mentor_id','tanggal_selesai'=>'DATE DEFAULT NULL AFTER tanggal_mulai') as $name=>$definition) {
        if(!in_array($name,$columns,true)) $pdo->exec('ALTER TABLE users ADD COLUMN '.$name.' '.$definition);
    }
    $pdo->exec("CREATE TABLE IF NOT EXISTS sop (id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, judul VARCHAR(160) NOT NULL, isi MEDIUMTEXT NOT NULL, diperbarui TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX idx_sop_judul (judul)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}
function valid_profile_date($value) {
    if ($value === null || $value === '') return null;
    $date=DateTime::createFromFormat('!Y-m-d',(string)$value);
    return $date && $date->format('Y-m-d')===(string)$value ? (string)$value : false;
}
function login_attempt_keys($username,$role,$clientId) {
    $config=app_config();
    $secret=isset($config['setup_key'])&&$config['setup_key']!==''?(string)$config['setup_key']:'presensi-login-throttle';
    $ip=isset($_SERVER['REMOTE_ADDR'])?$_SERVER['REMOTE_ADDR']:'unknown';
    $clientId=preg_match('/^[a-f0-9]{32}$/i',(string)$clientId)?strtolower((string)$clientId):hash('sha256',$ip.'|'.(isset($_SERVER['HTTP_USER_AGENT'])?$_SERVER['HTTP_USER_AGENT']:''));
    return array(hash_hmac('sha256','login:'.$role.':'.$username.':'.$ip.':'.$clientId,$secret));
}
function login_lock_seconds($keys) {
    $pdo=db(); $q=$pdo->prepare('SELECT locked_until FROM login_attempts WHERE attempt_key=?'); $shorten=$pdo->prepare('UPDATE login_attempts SET locked_until=? WHERE attempt_key=?'); $now=date('Y-m-d H:i:s'); $wait=0;
    foreach($keys as $key){
        $q->execute(array($key)); $until=$q->fetchColumn();
        if($until&&$until>$now){
            $seconds=strtotime($until)-time();
            if($seconds>60){$until=date('Y-m-d H:i:s',time()+60);$shorten->execute(array($until,$key));$seconds=60;}
            $wait=max($wait,$seconds);
        }
    }
    return max(0,$wait);
}
function record_login_failure($keys) {
    $pdo=db(); $now=new DateTimeImmutable('now',new DateTimeZone('Asia/Jakarta')); $wait=0;
    foreach($keys as $key){
        $pdo->beginTransaction();
        try {
            $insert=$pdo->prepare('INSERT IGNORE INTO login_attempts(attempt_key,failures,window_started,locked_until) VALUES(?,0,?,NULL)');
            $insert->execute(array($key,$now->format('Y-m-d H:i:s')));
            $q=$pdo->prepare('SELECT failures,window_started,locked_until FROM login_attempts WHERE attempt_key=? FOR UPDATE'); $q->execute(array($key)); $row=$q->fetch();
            $start=new DateTimeImmutable($row['window_started'],new DateTimeZone('Asia/Jakarta'));
            $failures=($now->getTimestamp()-$start->getTimestamp()>900)?0:(int)$row['failures'];
            if (!empty($row['locked_until'])&&$row['locked_until']>$now->format('Y-m-d H:i:s')) {
                $wait=max($wait,strtotime($row['locked_until'])-time());
                $pdo->commit(); continue;
            }
            $failures++;
            $windowStart=$failures===1?$now->format('Y-m-d H:i:s'):$row['window_started'];
            $lockedUntil=$failures>=3?$now->modify('+1 minute')->format('Y-m-d H:i:s'):null;
            $update=$pdo->prepare('UPDATE login_attempts SET failures=?,window_started=?,locked_until=? WHERE attempt_key=?');
            $update->execute(array(min(3,$failures),$windowStart,$lockedUntil,$key));
            if($lockedUntil)$wait=max($wait,60);
            $pdo->commit();
        } catch(Throwable $e) { if($pdo->inTransaction())$pdo->rollBack(); throw $e; }
    }
    return max(0,$wait);
}
function clear_login_attempts($keys,$clearIp) {
    $q=db()->prepare('DELETE FROM login_attempts WHERE attempt_key=?');
    $q->execute(array($keys[0]));
    if($clearIp&&isset($keys[1]))$q->execute(array($keys[1]));
}
function excel_column_name($number) {
    $name='';
    while($number>0){$remainder=($number-1)%26;$name=chr(65+$remainder).$name;$number=(int)(($number-1)/26);}
    return $name;
}
function excel_zip_package($files) {
    $zip=''; $central=''; $offset=0; $dosTime=((int)date('H')<<11)|((int)date('i')<<5)|(int)(date('s')/2);
    $dosDate=(((int)date('Y')-1980)<<9)|((int)date('n')<<5)|(int)date('j');
    foreach($files as $path=>$contents){
        $name=str_replace('\\','/',$path); $compressed=gzdeflate($contents,6);
        if($compressed===false)throw new RuntimeException('Tidak dapat mengompres berkas Excel.');
        $crc=crc32($contents); $nameLength=strlen($name); $compressedLength=strlen($compressed); $size=strlen($contents);
        $local=pack('VvvvvvVVVvv',0x04034b50,20,0,8,$dosTime,$dosDate,$crc,$compressedLength,$size,$nameLength,0).$name.$compressed;
        $directory=pack('VvvvvvvVVVvvvvvVV',0x02014b50,20,20,0,8,$dosTime,$dosDate,$crc,$compressedLength,$size,$nameLength,0,0,0,0,0,$offset).$name;
        $zip.=$local; $central.=$directory; $offset+=strlen($local);
    }
    $count=count($files); $zip.=$central.pack('VvvvvVVv',0x06054b50,0,0,$count,$count,strlen($central),$offset,0);
    return $zip;
}
function make_attendance_xlsx($data) {
    $days=$data['days']; $dayCount=count($days); $summaryStart=8+$dayCount; $lastColumn=$summaryStart+3;
    $monthNumber=(int)substr($data['bulan'],5,2);$monthNames=array(1=>'JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER');
    $monthLabel=(isset($monthNames[$monthNumber])?$monthNames[$monthNumber]:'REKAP').' '.substr($data['bulan'],0,4);
    $lastRow=3+count($data['ps']); $lastCell=excel_column_name($lastColumn).$lastRow;
    $xmlEscape=function($value){return htmlspecialchars((string)$value,ENT_XML1|ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');};
    $dateLabel=function($value){return $value?date('d/m/Y',strtotime($value)):'';};
    $inlineCell=function($reference,$value,$style=0)use($xmlEscape){
        if($value===null||$value==='')return '';
        return '<c r="'.$reference.'" s="'.$style.'" t="inlineStr"><is><t xml:space="preserve">'.$xmlEscape($value).'</t></is></c>';
    };
    $numberCell=function($reference,$value,$style=0){return '<c r="'.$reference.'" s="'.$style.'"><v>'.(int)$value.'</v></c>';};
    $columnXml='<cols>';
    $widths=array(1=>7,2=>24,3=>13,4=>24,5=>22,6=>15,7=>15);
    for($column=1;$column<=$lastColumn;$column++){
        $width=isset($widths[$column])?$widths[$column]:($column<$summaryStart?12:11);
        $columnXml.='<col min="'.$column.'" max="'.$column.'" width="'.$width.'" customWidth="1"/>';
    }
    $columnXml.='</cols>';
    $sheet='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:'.$lastCell.'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A4" sqref="A4"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/>'.$columnXml.'<sheetData>';
    $headers=array('No','Nama','Status','Instansi','Mentor','Tanggal Mulai','Tanggal Selesai'); $sheet.='<row r="1" ht="28" customHeight="1">';
    foreach($headers as $i=>$label)$sheet.=$inlineCell(excel_column_name($i+1).'1',$label,1);
    if($dayCount)$sheet.=$inlineCell(excel_column_name(8).'1',$monthLabel,2);
    $summaryLabels=array('Sakit','Izin','Alpha','Telat');
    foreach($summaryLabels as $i=>$label)$sheet.=$inlineCell(excel_column_name($summaryStart+$i).'1',$label,5);
    $sheet.='</row><row r="2" ht="22">';
    foreach($days as $i=>$day)$sheet.=$numberCell(excel_column_name(8+$i).'2',(int)substr($day,8,2),3);
    $sheet.='</row><row r="3" ht="22">';
    foreach($days as $i=>$day)$sheet.=$inlineCell(excel_column_name(8+$i).'3','Masuk',4);
    $sheet.='</row>';
    $mentorNames=array();
    foreach(db()->query('SELECT id,nama FROM mentors')->fetchAll() as $mentor)$mentorNames[$mentor['id']]=$mentor['nama'];
    $rowNumber=4;
    foreach($data['ps'] as $participant){
        $sheet.='<row r="'.$rowNumber.'">';
        $sheet.=$numberCell('A'.$rowNumber,$rowNumber-3,7);
        $sheet.=$inlineCell('B'.$rowNumber,$participant['nama'],6);
        $sheet.=$inlineCell('C'.$rowNumber,$participant['status'],7);
        $sheet.=$inlineCell('D'.$rowNumber,$participant['instansi'],6);
        $sheet.=$inlineCell('E'.$rowNumber,isset($mentorNames[$participant['mentor_id']])?$mentorNames[$participant['mentor_id']]:'',6);
        $sheet.=$inlineCell('F'.$rowNumber,$dateLabel($participant['tanggal_mulai']),7);
        $sheet.=$inlineCell('G'.$rowNumber,$dateLabel($participant['tanggal_selesai']),7);
        foreach($days as $i=>$day){
            $record=$participant['recs'][$day]; $value='';
            if($record){if($record['status']==='izin')$value='Izin';elseif($record['status']==='sakit')$value='Sakit';elseif(!empty($record['masuk']))$value=substr($record['masuk'],0,5);}
            elseif($day<date('Y-m-d')&&$day>=$participant['created'])$value='Alpha';
            $sheet.=$inlineCell(excel_column_name(8+$i).$rowNumber,$value,7);
        }
        foreach(array('sakit','izin','alpha','telat') as $i=>$key)$sheet.=$numberCell(excel_column_name($summaryStart+$i).$rowNumber,$participant['stat'][$key],8);
        $sheet.='</row>'; $rowNumber++;
    }
    $merges=array();
    foreach(range(1,7) as $column)$merges[]=excel_column_name($column).'1:'.excel_column_name($column).'3';
    if($dayCount)$merges[]=excel_column_name(8).'1:'.excel_column_name(7+$dayCount).'1';
    foreach(range(0,3) as $i){$column=excel_column_name($summaryStart+$i);$merges[]=$column.'1:'.$column.'3';}
    $mergeXml='<mergeCells count="'.count($merges).'">';foreach($merges as $range)$mergeXml.='<mergeCell ref="'.$range.'"/>';$mergeXml.='</mergeCells>';
    $sheet.='</sheetData>'.$mergeXml.'<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>';
    $contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
    $rootRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    $workbook='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Presensi" sheetId="1" r:id="rId1"/></sheets></workbook>';
    $workbookRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    $styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9EAD3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF1F8"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF555555"/></left><right style="thin"><color rgb="FF555555"/></right><top style="thin"><color rgb="FF555555"/></top><bottom style="thin"><color rgb="FF555555"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return excel_zip_package(array('[Content_Types].xml'=>$contentTypes,'_rels/.rels'=>$rootRels,'xl/workbook.xml'=>$workbook,'xl/_rels/workbook.xml.rels'=>$workbookRels,'xl/styles.xml'=>$styles,'xl/worksheets/sheet1.xml'=>$sheet));
}
function data_for_board($u, $query) {
    $today = date_time_wib(); $month = isset($query['bulan']) && preg_match('/^\d{4}-\d{2}$/', $query['bulan']) ? $query['bulan'] : substr($today['tgl'], 0, 7);
    if ($u['role'] === 'mentor') {
        $allParticipants = false;
        $mids = array((int)$u['mentor_profile_id']);
    } else {
        $allParticipants = $u['role'] === 'admin' && empty($query['mentor']);
        if (!empty($query['mentor'])) $mids = array((int)$query['mentor']);
        else $mids = array_map('intval', db()->query('SELECT id FROM mentors')->fetchAll(PDO::FETCH_COLUMN));
    }
    $ps = array();
    if ($allParticipants) {
        $ps = db()->query("SELECT id,nama,username,status,instansi,mentor_id,tanggal_mulai,tanggal_selesai,created FROM users WHERE role='peserta' AND approval_status=1 ORDER BY nama")->fetchAll();
    } elseif (count($mids)) {
        $marks = implode(',', array_fill(0, count($mids), '?'));
        $q = db()->prepare("SELECT id,nama,username,status,instansi,mentor_id,tanggal_mulai,tanggal_selesai,created FROM users WHERE role='peserta' AND approval_status=1 AND mentor_id IN ($marks) ORDER BY nama");
        $q->execute($mids); $ps = $q->fetchAll();
    }
    $q = db()->prepare('SELECT * FROM absen WHERE tgl LIKE ?'); $q->execute(array($month . '-%')); $records = array();
    foreach ($q->fetchAll() as $r) $records[$r['user_id'] . '_' . $r['tgl']] = $r;
    $holidays = libur_map(); $days = workdays($month, $holidays);
    foreach ($ps as &$p) {
        $p['id'] = (int)$p['id']; $p['mentor_id'] = $p['mentor_id'] === null ? null : (int)$p['mentor_id'];
        $stat = array('hadir'=>0,'telat'=>0,'izin'=>0,'sakit'=>0,'alpha'=>0); $recs = array();
        foreach ($days as $d) {
            $r = isset($records[$p['id'] . '_' . $d]) ? $records[$p['id'] . '_' . $d] : null; $recs[$d] = $r;
            if ($r) { if ($r['status'] === 'hadir' || $r['status'] === 'telat') $stat['hadir']++; if ($r['status'] === 'telat') $stat['telat']++; if ($r['status'] === 'izin') $stat['izin']++; if ($r['status'] === 'sakit') $stat['sakit']++; }
            elseif ($d < $today['tgl'] && $d >= $p['created']) $stat['alpha']++;
        }
        $p['stat'] = $stat; $p['recs'] = $recs;
    }
    unset($p);
    return array('bulan'=>$month,'days'=>$days,'ps'=>$ps,'lb'=>$holidays,'mids'=>$mids);
}

$route = trim(isset($_GET['route']) ? $_GET['route'] : '', '/'); $method = $_SERVER['REQUEST_METHOD']; $input = body_json();
$protected = in_array($route, array('logout','change-password','location-check','me','absen','board','export','libur','peserta','mentors','registrations','sop'), true) || preg_match('#^peserta/\d+$#', $route) || preg_match('#^mentors/\d+$#', $route) || preg_match('#^libur/\d{4}-\d{2}-\d{2}$#', $route) || preg_match('#^registrations/\d+$#', $route) || preg_match('#^sop/\d+$#', $route);
try {
    ensure_approval_column();
    ensure_mentor_login_schema();
    ensure_feature_schema();
    if ($route === 'mentors' && $method === 'GET') { json_out(db()->query('SELECT id,nama FROM mentors ORDER BY nama')->fetchAll(), 200); }
    if ($route === 'register' && $method === 'POST') {
        ensure_role_username_index();
        $role = isset($input['role']) ? $input['role'] : '';
        if ($role !== 'peserta') fail('Pendaftaran umum hanya untuk peserta.', 403);
        $name = trim(isset($input['nama']) ? $input['nama'] : '');
        $username = strtolower(trim(isset($input['username']) ? $input['username'] : ''));
        $status = isset($input['status']) ? $input['status'] : '';
        $instansi = trim(isset($input['instansi']) ? $input['instansi'] : '');
        $mentorId = isset($input['mentor_id']) ? (int)$input['mentor_id'] : 0;
        if ($name === '' || $username === '' || $instansi === '') fail('Nama, username, dan instansi wajib diisi.', 400);
        if (strlen($name)>160||strlen($username)>80||strlen($instansi)>180) fail('Data terlalu panjang.',400);
        if (!in_array($status, array('PKL','Magang'), true)) fail('Pilih status PKL atau Magang.', 400);
        $q = db()->prepare('SELECT id FROM mentors WHERE id=?'); $q->execute(array($mentorId));
        if (!$q->fetch()) fail('Pilih mentor pembimbing yang tersedia.', 400);
        $q = db()->prepare("SELECT id FROM users WHERE username=? AND role='peserta'"); $q->execute(array($username));
        if ($q->fetch()) fail('Username sudah dipakai.', 409);
        $start=valid_profile_date(isset($input['tanggal_mulai'])?$input['tanggal_mulai']:'');
        $end=valid_profile_date(isset($input['tanggal_selesai'])?$input['tanggal_selesai']:'');
        if(!$start||$start===false||$end===false||($start&&$end&&$end<$start)) fail('Tanggal mulai wajib diisi dan tanggal selesai harus sesudah tanggal mulai.',400);
        $q = db()->prepare("INSERT INTO users(username,nama,role,password_hash,approval_status,status,instansi,mentor_id,tanggal_mulai,tanggal_selesai,created) VALUES(?,?,'peserta',NULL,0,?,?,?,?,?,?)");
        $q->execute(array($username,$name,$status,$instansi,$mentorId,$start,$end,date('Y-m-d')));
        json_out(array('ok'=>true,'approval'=>'pending'), 200);
    }
    $u = current_user((bool)$protected);
    if ($route === 'registrations' && $method === 'GET') {
        require_role($u,array('admin','mentor'));
        if ($u['role']==='mentor') {
            $q=db()->prepare("SELECT u.id,u.nama,u.username,u.status,u.instansi,u.tanggal_mulai,u.tanggal_selesai,u.created,u.approval_status,m.nama AS mentor FROM users u LEFT JOIN mentors m ON m.id=u.mentor_id WHERE u.role='peserta' AND u.approval_status=0 AND u.mentor_id=? ORDER BY u.created ASC,u.id ASC");
            $q->execute(array((int)$u['mentor_profile_id']));
        } else {
            $q=db()->query("SELECT u.id,u.nama,u.username,u.status,u.instansi,u.tanggal_mulai,u.tanggal_selesai,u.created,u.approval_status,m.nama AS mentor FROM users u LEFT JOIN mentors m ON m.id=u.mentor_id WHERE u.role='peserta' AND u.approval_status IN (0,2) ORDER BY u.approval_status ASC,u.created ASC,u.id ASC");
        }
        json_out($q->fetchAll(),200);
    }
    if (preg_match('#^registrations/(\d+)$#',$route,$match) && $method === 'POST') {
        require_role($u,array('admin','mentor'));
        $id=(int)$match[1]; $action=isset($input['action'])?(string)$input['action']:'';
        if ($action==='approve') {
            if ($u['role']==='mentor') {
                $q=db()->prepare("UPDATE users SET approval_status=1 WHERE id=? AND role='peserta' AND approval_status=0 AND mentor_id=?");
                $q->execute(array($id,(int)$u['mentor_profile_id']));
            } else {
                $q=db()->prepare("UPDATE users SET approval_status=1 WHERE id=? AND role='peserta' AND approval_status IN (0,2)");
                $q->execute(array($id));
            }
            if (!$q->rowCount()) fail('Pendaftaran tidak ditemukan atau sudah diproses.',404);
            json_out(array('ok'=>true),200);
        }
        if ($action==='reject') {
            if ($u['role']==='mentor') {
                $q=db()->prepare("UPDATE users SET approval_status=2 WHERE id=? AND role='peserta' AND approval_status=0 AND mentor_id=?");
                $q->execute(array($id,(int)$u['mentor_profile_id']));
            } else {
                $q=db()->prepare("UPDATE users SET approval_status=2 WHERE id=? AND role='peserta' AND approval_status=0");
                $q->execute(array($id));
            }
            if (!$q->rowCount()) fail('Pendaftaran tidak ditemukan atau sudah diproses.',404);
            json_out(array('ok'=>true),200);
        }
        if ($action==='delete') {
            require_role($u,array('admin'));
            $q=db()->prepare("DELETE FROM users WHERE id=? AND role='peserta' AND approval_status=2");
            $q->execute(array($id));
            if (!$q->rowCount()) fail('Akun yang ditolak tidak ditemukan.',404);
            json_out(array('ok'=>true),200);
        }
        fail('Aksi persetujuan tidak valid.',400);
    }
    if ($route === 'mentors' && $method === 'POST') {
        require_role($u, array('admin'));
        $name = trim(isset($input['nama']) ? $input['nama'] : '');
        $username = strtolower(trim(isset($input['username']) ? $input['username'] : ''));
        $password = (string)(isset($input['password']) ? $input['password'] : '');
        if ($name === '' || $username === '' || $password === '') fail('Nama, username, dan password mentor wajib diisi.', 400);
        if (strlen($name)>160 || strlen($username)>80 || strlen($password)<6 || strlen($password)>256) fail('Password mentor harus 6 sampai 256 karakter; data lainnya terlalu panjang.',400);
        $pdo=db();
        $check=$pdo->prepare("SELECT id FROM users WHERE username=? AND role IN ('admin','mentor') LIMIT 1"); $check->execute(array($username));
        if($check->fetch())fail('Username itu sudah dipakai admin atau mentor lain.',409);
        try {
            $pdo->beginTransaction();
            $q=$pdo->prepare("INSERT INTO users(username,nama,role,password_hash,approval_status,created) VALUES(?,?,'mentor',?,1,?)");
            $q->execute(array($username,$name,password_hash($password,PASSWORD_DEFAULT),date('Y-m-d')));
            $userId=(int)$pdo->lastInsertId();
            $q=$pdo->prepare('INSERT INTO mentors(nama,created,user_id) VALUES(?,?,?)'); $q->execute(array($name,date('Y-m-d'),$userId));
            $pdo->commit();
        } catch(PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if ($e->getCode()==='23000') fail('Username mentor sudah digunakan.',409);
            throw $e;
        }
        json_out(array('ok'=>true), 200);
    }
    if ($route === 'login' && $method === 'POST') {
        $username = strtolower(trim(isset($input['username']) ? $input['username'] : ''));
        if ($username===''||strlen($username)>80) fail('Username tidak valid.',400);
        ensure_role_username_index();
        $loginRole=isset($input['role'])?(string)$input['role']:'peserta';
        if(!in_array($loginRole,array('admin','peserta','mentor','staff'),true))fail('Pilih jenis akun yang valid.',400);
        ensure_login_attempt_table();
        $attemptKeys=login_attempt_keys($username,$loginRole,isset($input['client_id'])?$input['client_id']:'');
        $blockedFor=login_lock_seconds($attemptKeys);
        if($blockedFor>0)json_out(array('error'=>'Terlalu banyak percobaan. Coba lagi dalam '.ceil($blockedFor/60).' menit.','retry_after'=>$blockedFor),429);
        db()->exec('DELETE FROM login_attempts WHERE window_started < DATE_SUB(NOW(), INTERVAL 1 DAY) AND (locked_until IS NULL OR locked_until < NOW())');
        db()->exec('DELETE FROM sessions WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)');
        $loginPassword=(string)(isset($input['password'])?$input['password']:'');
        if ($loginRole==='staff') {
            $q=db()->prepare("SELECT * FROM users WHERE username=? AND role IN ('admin','mentor') ORDER BY id"); $q->execute(array($username)); $staffMatches=$q->fetchAll();
            if (count($staffMatches)>1) {
                $validMatches=array();
                foreach($staffMatches as $staff)if(!empty($staff['password_hash'])&&password_verify($loginPassword,$staff['password_hash']))$validMatches[]=$staff;
                $u=count($validMatches)===1 ? $validMatches[0] : null;
            } else {
                $u=count($staffMatches) ? $staffMatches[0] : null;
            }
        } else {
            $q = db()->prepare('SELECT * FROM users WHERE username=? AND role=?'); $q->execute(array($username,$loginRole)); $u = $q->fetch();
        }
        if ($loginRole==='peserta' && $u && (int)$u['approval_status']!==1) {
            $message=(int)$u['approval_status']===2?'Pendaftaran ditolak. Hubungi administrator jika ada kekeliruan.':'Akun masih menunggu persetujuan admin.';
            json_out(array('error'=>$message,'approval_required'=>true),403);
        }
        if ($loginRole!=='peserta' && trim($loginPassword) === '') json_out(array('error'=>'Akun ini memerlukan password.','password_required'=>true), 400);
        $adminId = (int)db()->query("SELECT COALESCE(MIN(id),0) FROM users WHERE role='admin'")->fetchColumn();
        $valid = $u && ($u['role']==='peserta' || (strlen($loginPassword)<=256 && !empty($u['password_hash']) && password_verify($loginPassword, $u['password_hash']))) && ($u['role']!=='admin' || (int)$u['id'] === $adminId);
        if (!$valid) {
            $wait=record_login_failure($attemptKeys);
            if($wait>0)json_out(array('error'=>'3 kali salah. Login dikunci selama 1 menit.','retry_after'=>$wait),429);
            fail('Username atau password salah', 401);
        }
        clear_login_attempts($attemptKeys,$u['role']==='admin');
        $token = bin2hex(random_bytes(32)); $q = db()->prepare('INSERT INTO sessions(token,user_id) VALUES(?,?)'); $q->execute(array($token,$u['id'])); json_out(array('token'=>$token), 200);
    }
    if ($route === 'logout' && $method === 'POST') {
        $authHeader=request_header('Authorization');
        if (!preg_match('/^Bearer\s+([a-f0-9]{64})$/i',$authHeader,$logoutToken)) fail('Sesi tidak valid.',401);
        $q=db()->prepare('DELETE FROM sessions WHERE user_id=? AND token=?'); $q->execute(array($u['id'],$logoutToken[1]));
        json_out(array('ok'=>true),200);
    }
    if ($route === 'change-password' && $method === 'POST') {
        require_role($u,array('admin','mentor'));
        $currentPassword=(string)(isset($input['current_password'])?$input['current_password']:'');
        $newPassword=(string)(isset($input['new_password'])?$input['new_password']:'');
        if (strlen($newPassword)<6||strlen($newPassword)>256) fail('Password baru harus 6 sampai 256 karakter.',400);
        if (empty($u['password_hash'])||!password_verify($currentPassword,$u['password_hash'])) fail('Password saat ini salah.',401);
        $q=db()->prepare("UPDATE users SET password_hash=? WHERE id=? AND role=?");
        $q->execute(array(password_hash($newPassword,PASSWORD_DEFAULT),$u['id'],$u['role']));
        $authHeader=request_header('Authorization');
        preg_match('/^Bearer\s+([a-f0-9]{64})$/i',$authHeader,$tokenMatch);
        if (!empty($tokenMatch[1])) {
            $q=db()->prepare('DELETE FROM sessions WHERE user_id=? AND token<>?');
            $q->execute(array($u['id'],$tokenMatch[1]));
        }
        json_out(array('ok'=>true),200);
    }
    if ($route === 'location-check' && $method === 'POST') {
        require_role($u,array('peserta')); $point=coordinates(isset($input['lat'])?$input['lat']:null,isset($input['lng'])?$input['lng']:null); if (!$point) fail('Koordinat lokasi tidak valid',400);
        $c=app_config(); $distance=distance_meters(array((float)$c['office_lat'],(float)$c['office_lng']),$point); json_out(array('within'=>$distance<=(float)$c['office_radius'],'distance'=>round($distance,1),'radius'=>(int)$c['office_radius']),200);
    }
    if ($route === 'me' && $method === 'GET') {
        $today=date_time_wib(); $q=db()->prepare('SELECT nama FROM mentors WHERE id=?'); $q->execute(array($u['mentor_id'])); $mentor=$q->fetchColumn(); $holidays=libur_map(); $q=db()->prepare('SELECT masuk,pulang,status,ket FROM absen WHERE user_id=? AND tgl=?'); $q->execute(array($u['id'],$today['tgl'])); $record=$q->fetch() ?: new stdClass(); $config=app_config();
        $work=workdays(substr($today['tgl'],0,7),$holidays); $friday=(int)date('N',strtotime($today['tgl']))===5;
        json_out(array('id'=>(int)$u['id'],'nama'=>$u['nama'],'role'=>$u['role'],'status'=>$u['status'],'instansi'=>$u['instansi'],'tanggal_mulai'=>$u['tanggal_mulai'],'tanggal_selesai'=>$u['tanggal_selesai'],'mentor'=>$mentor?:null,'tgl'=>$today['tgl'],'libur'=>isset($holidays[$today['tgl']])&&!cuti_bersama($holidays[$today['tgl']])?$holidays[$today['tgl']]:null,'libur_atau_weekend'=>!in_array($today['tgl'],$work,true),'jam_masuk'=>$config['jam_masuk'],'jam_pulang'=>$friday?'18:00':'17:30','today'=>$record),200);
    }
    if ($route === 'absen' && $method === 'POST') {
        require_role($u,array('peserta')); $now=date_time_wib(); $holidays=libur_map(); if (!in_array($now['tgl'],workdays(substr($now['tgl'],0,7),$holidays),true)) fail('Hari ini libur, tidak perlu absen',400);
        $q=db()->prepare('SELECT * FROM absen WHERE user_id=? AND tgl=?'); $q->execute(array($u['id'],$now['tgl'])); $record=$q->fetch(); $type=isset($input['tipe'])?$input['tipe']:'';
        if ($type==='masuk'||$type==='pulang') {
            $point=coordinates(isset($input['lat'])?$input['lat']:null,isset($input['lng'])?$input['lng']:null); if (!$point) fail('Lokasi perangkat wajib disertakan untuk presensi',400);
            $c=app_config(); $isWithinOffice=distance_meters(array((float)$c['office_lat'],(float)$c['office_lng']),$point)<=(float)$c['office_radius'];
            $locationStatus=$isWithinOffice?'office':'outside';
            $replaceLeave=false;
            if($type==='masuk'&&$record){
                $replaceLeave=in_array($record['status'],array('izin','sakit'),true)&&empty($record['masuk']);
                if(!$replaceLeave)fail('Presensi masuk hari ini sudah tercatat.',400);
                ensure_attachment_columns();
            }
            if ($type==='pulang') {
                $checkoutMinimum=(int)date('N',strtotime($now['tgl']))===5?'18:00':'17:30';
                if (substr($now['jam'],0,5)<$checkoutMinimum) fail('Absen pulang baru bisa dilakukan mulai pukul '.$checkoutMinimum.'.',400);
            }
            $photo=save_photo(isset($input['foto'])?$input['foto']:''); if (!$photo) fail('Foto tidak valid',400);
            if ($type==='masuk') {
                $status=substr($now['jam'],0,5)>$c['jam_masuk']?'telat':'hadir';
                if($replaceLeave){
                    $q=db()->prepare('UPDATE absen SET mentor_id=?,masuk=?,status=?,ket=NULL,lok=?,foto_masuk=?,lampiran=NULL,lampiran_nama=NULL WHERE id=?');
                    $q->execute(array($u['mentor_id'],$now['jam'],$status,$locationStatus,$photo,$record['id']));
                    if(!empty($record['lampiran'])){$file=basename($record['lampiran']);if($record['lampiran']==='/uploads/'.$file){$path=__DIR__.'/uploads/'.$file;if(is_file($path))@unlink($path);}}
                } else {
                    if ($record) fail('Presensi masuk hari ini sudah tercatat.',400);
                    $q=db()->prepare('INSERT INTO absen(user_id,mentor_id,tgl,masuk,status,lok,foto_masuk) VALUES(?,?,?,?,?,?,?)');
                    $q->execute(array($u['id'],$u['mentor_id'],$now['tgl'],$now['jam'],$status,$locationStatus,$photo));
                }
            }
            else {
                if (!$record||!$record['masuk']||$record['pulang']) fail('Belum absen masuk atau sudah pulang',400);
                $recordLocation=$record['lok']==='outside'||$locationStatus==='outside'?'outside':'office';
                $q=db()->prepare('UPDATE absen SET pulang=?,foto_pulang=?,lok=? WHERE id=?');
                $q->execute(array($now['jam'],$photo,$recordLocation,$record['id']));
            }
        } elseif ($type==='izin'||$type==='sakit') {
            if ($record) fail('Sudah ada presensi hari ini',400);
            ensure_attachment_columns();
            if (empty($input['lampiran'])) fail('Lampiran foto atau PDF wajib disertakan untuk pengajuan izin/sakit.',400);
            $attachment=save_attachment($input['lampiran'],isset($input['lampiran_nama'])?$input['lampiran_nama']:'');
            if ($attachment===false) fail('Folder uploads belum bisa ditulisi. Periksa izin folder uploads di hosting.',500);
            if (!$attachment) fail('Lampiran harus berupa foto JPG, PNG, WebP atau PDF dengan ukuran maksimal 5 MB.',400);
            $attachmentPath=$attachment['path']; $attachmentName=$attachment['name'];
            $q=db()->prepare('INSERT INTO absen(user_id,mentor_id,tgl,status,ket,lampiran,lampiran_nama) VALUES(?,?,?,?,?,?,?)');
            $q->execute(array($u['id'],$u['mentor_id'],$now['tgl'],$type,substr(isset($input['ket'])?$input['ket']:'',0,200),$attachmentPath,$attachmentName));
        }
        else fail('Tipe tidak valid',400);
        json_out(array('ok'=>true,'jam'=>$now['jam']),200);
    }
    if ($route === 'board' && $method === 'GET') {
        require_role($u,array('admin','mentor')); $d=data_for_board($u,$_GET); $today=isset($_GET['tgl'])&&preg_match('/^\d{4}-\d{2}-\d{2}$/',$_GET['tgl'])?$_GET['tgl']:date('Y-m-d');
        $q=db()->prepare('SELECT * FROM absen WHERE tgl=?'); $q->execute(array($today)); $attendance=array(); foreach($q->fetchAll() as $r)$attendance[$r['user_id']]=$r;
        $mentors=db()->query('SELECT id,nama FROM mentors ORDER BY nama')->fetchAll(); $mentorNames=array(); foreach($mentors as $m)$mentorNames[$m['id']]=$m['nama'];
        if ($u['role']==='admin') $mentors=db()->query('SELECT m.id,m.nama,m.user_id,u.username FROM mentors m LEFT JOIN users u ON u.id=m.user_id ORDER BY m.nama')->fetchAll();
        $participants=array(); foreach($d['ps'] as $p)$participants[]=array('id'=>$p['id'],'nama'=>$p['nama'],'username'=>$p['username'],'status'=>$p['status'],'instansi'=>$p['instansi'],'tanggal_mulai'=>$p['tanggal_mulai'],'tanggal_selesai'=>$p['tanggal_selesai'],'mentor'=>isset($mentorNames[$p['mentor_id']])?$mentorNames[$p['mentor_id']]:null,'stat'=>$p['stat'],'hari'=>isset($attendance[$p['id']])?$attendance[$p['id']]:null);
        json_out(array('bulan'=>$d['bulan'],'tgl'=>$today,'libur'=>isset($d['lb'][$today])&&!cuti_bersama($d['lb'][$today])?$d['lb'][$today]:null,'mentors'=>$u['role']==='admin'?$mentors:array(),'peserta'=>$participants),200);
    }
    if (preg_match('#^mentors/(\d+)$#',$route,$match)) {
        require_role($u,array('admin'));
        $id=(int)$match[1]; $q=db()->prepare('SELECT m.id,m.nama,m.user_id,u.username FROM mentors m LEFT JOIN users u ON u.id=m.user_id WHERE m.id=?'); $q->execute(array($id)); $mentor=$q->fetch();
        if (!$mentor) fail('Mentor tidak ditemukan.',404);
        if ($method==='PUT') {
            $name=trim(isset($input['nama'])?$input['nama']:'');
            $username=strtolower(trim(isset($input['username'])?$input['username']:''));
            $password=(string)(isset($input['password'])?$input['password']:'');
            if ($name==='' || $username==='') fail('Nama dan username mentor wajib diisi.',400);
            if(strlen($name)>160||strlen($username)>80||($password!==''&&strlen($password)<6)||strlen($password)>256)fail('Password mentor baru harus 6 sampai 256 karakter; data lainnya terlalu panjang.',400);
            if (!$mentor['user_id'] && $password==='') fail('Password wajib diisi untuk mengaktifkan login mentor ini.',400);
            $pdo=db();
            $check=$pdo->prepare("SELECT id FROM users WHERE username=? AND role IN ('admin','mentor') AND id<>? LIMIT 1");
            $check->execute(array($username,$mentor['user_id']?(int)$mentor['user_id']:0));
            if($check->fetch())fail('Username itu sudah dipakai admin atau mentor lain.',409);
            try {
                $pdo->beginTransaction();
                if ($mentor['user_id']) {
                    if ($password!=='') {
                        $q=$pdo->prepare("UPDATE users SET username=?,nama=?,password_hash=? WHERE id=? AND role='mentor'");
                        $q->execute(array($username,$name,password_hash($password,PASSWORD_DEFAULT),(int)$mentor['user_id']));
                    } else {
                        $q=$pdo->prepare("UPDATE users SET username=?,nama=? WHERE id=? AND role='mentor'");
                        $q->execute(array($username,$name,(int)$mentor['user_id']));
                    }
                } else {
                    $q=$pdo->prepare("INSERT INTO users(username,nama,role,password_hash,approval_status,created) VALUES(?,?,'mentor',?,1,?)");
                    $q->execute(array($username,$name,password_hash($password,PASSWORD_DEFAULT),date('Y-m-d')));
                    $mentor['user_id']=(int)$pdo->lastInsertId();
                }
                $q=$pdo->prepare('UPDATE mentors SET nama=?,user_id=? WHERE id=?'); $q->execute(array($name,(int)$mentor['user_id'],$id));
                $pdo->commit();
            } catch(PDOException $e) {
                if($pdo->inTransaction())$pdo->rollBack();
                if($e->getCode()==='23000')fail('Username mentor sudah digunakan.',409);
                throw $e;
            }
            json_out(array('ok'=>true),200);
        }
        if ($method==='DELETE') {
            $pdo=db();
            if ($mentor['user_id']) { $q=$pdo->prepare("DELETE FROM users WHERE id=? AND role='mentor'"); $q->execute(array((int)$mentor['user_id'])); }
            $q=$pdo->prepare('DELETE FROM mentors WHERE id=?'); $q->execute(array($id));
            json_out(array('ok'=>true),200);
        }
    }
    if ($route==='sop' && $method==='GET') {
        $rows=db()->query('SELECT id,judul,isi,diperbarui FROM sop ORDER BY judul,id')->fetchAll();
        json_out($rows,200);
    }
    if ($route==='sop' && $method==='POST') {
        require_role($u,array('admin'));
        $title=trim(isset($input['judul'])?(string)$input['judul']:''); $content=trim(isset($input['isi'])?(string)$input['isi']:'');
        if($title===''||$content==='') fail('Judul dan isi SOP wajib diisi.',400);
        if(strlen($title)>160||strlen($content)>50000) fail('Judul maksimal 160 karakter dan isi maksimal 50.000 karakter.',400);
        $q=db()->prepare('INSERT INTO sop(judul,isi) VALUES(?,?)'); $q->execute(array($title,$content));
        json_out(array('ok'=>true,'id'=>(int)db()->lastInsertId()),201);
    }
    if (preg_match('#^sop/(\d+)$#',$route,$match)) {
        require_role($u,array('admin')); $id=(int)$match[1];
        if($method==='PUT') {
            $title=trim(isset($input['judul'])?(string)$input['judul']:''); $content=trim(isset($input['isi'])?(string)$input['isi']:'');
            if($title===''||$content==='') fail('Judul dan isi SOP wajib diisi.',400);
            if(strlen($title)>160||strlen($content)>50000) fail('Judul maksimal 160 karakter dan isi maksimal 50.000 karakter.',400);
            $q=db()->prepare('UPDATE sop SET judul=?,isi=? WHERE id=?'); $q->execute(array($title,$content,$id));
            if(!$q->rowCount()) { $q=db()->prepare('SELECT id FROM sop WHERE id=?'); $q->execute(array($id)); if(!$q->fetch()) fail('SOP tidak ditemukan.',404); }
            json_out(array('ok'=>true),200);
        }
        if($method==='DELETE') { $q=db()->prepare('DELETE FROM sop WHERE id=?'); $q->execute(array($id)); if(!$q->rowCount()) fail('SOP tidak ditemukan.',404); json_out(array('ok'=>true),200); }
    }
    if (preg_match('#^peserta/(\d+)$#',$route,$match)) {
        require_role($u,array('admin','mentor')); $id=(int)$match[1]; $q=db()->prepare("SELECT id,nama,username,status,instansi,mentor_id,tanggal_mulai,tanggal_selesai FROM users WHERE id=? AND role='peserta'"); $q->execute(array($id)); $p=$q->fetch();
        if (!$p) fail('Peserta tidak ditemukan',404);
        if($u['role']==='mentor'&&(int)$p['mentor_id']!==(int)$u['mentor_profile_id']) fail('Peserta ini bukan tanggung jawabmu.',403);
        if ($method==='GET') { $p['id']=(int)$p['id']; json_out($p,200); }
        if ($method==='PUT') {
            $name=trim(isset($input['nama'])?$input['nama']:''); $username=strtolower(trim(isset($input['username'])?$input['username']:'')); $status=isset($input['status'])?$input['status']:''; $instansi=trim(isset($input['instansi'])?$input['instansi']:'');
            if ($name===''||$username===''||$instansi==='') fail('Nama, username, dan instansi wajib diisi',400); if (!in_array($status,array('PKL','Magang'),true)) fail('Status harus PKL atau Magang',400);
            if(strlen($name)>160||strlen($username)>80||strlen($instansi)>180) fail('Data terlalu panjang.',400);
            $start=valid_profile_date(isset($input['tanggal_mulai'])?$input['tanggal_mulai']:'');
            $end=valid_profile_date(isset($input['tanggal_selesai'])?$input['tanggal_selesai']:'');
            if($start===false||$end===false||($start&&$end&&$end<$start)) fail('Tanggal mulai dan selesai tidak valid.',400);
            $mentorId=$p['mentor_id']===null?null:(int)$p['mentor_id'];
            if ($u['role']==='admin' && array_key_exists('mentor_id',$input)) {
                $mentorId=trim((string)$input['mentor_id'])===''?null:(int)$input['mentor_id'];
                if ($mentorId!==null) {
                    $q=db()->prepare('SELECT id FROM mentors WHERE id=?'); $q->execute(array($mentorId));
                    if (!$q->fetch()) fail('Pilih mentor yang tersedia.',400);
                }
            }
            try {
                $q=db()->prepare('UPDATE users SET nama=?,username=?,status=?,instansi=?,mentor_id=?,tanggal_mulai=?,tanggal_selesai=? WHERE id=?');
                $q->execute(array($name,$username,$status,$instansi,$mentorId,$start,$end,$id));
            } catch(PDOException $e){if($e->getCode()==='23000')fail('Username sudah dipakai',409);throw $e;} json_out(array('ok'=>true),200);
        }
        if ($method==='DELETE') {
            require_role($u,array('admin'));
            $q=db()->prepare('SELECT foto_masuk,foto_pulang,lampiran FROM absen WHERE user_id=?');$q->execute(array($id));$photos=$q->fetchAll();
            $q=db()->prepare('DELETE FROM users WHERE id=?');$q->execute(array($id)); foreach($photos as $row)foreach(array('foto_masuk','foto_pulang','lampiran') as $key)if(!empty($row[$key])){$file=basename($row[$key]);if($file===$row[$key]||$row[$key]==='/uploads/'.$file){$path=__DIR__.'/uploads/'.$file;if(is_file($path))@unlink($path);}}
            json_out(array('ok'=>true),200);
        }
    }
    if ($route === 'libur' && $method === 'GET') { require_role($u,array('admin')); $q=db()->prepare('SELECT tgl,ket FROM libur WHERE tgl>=? ORDER BY tgl');$q->execute(array(date('Y').'-01-01'));json_out($q->fetchAll(),200); }
    if ($route === 'libur' && $method === 'POST') { require_role($u,array('admin'));$d=isset($input['tgl'])?$input['tgl']:'';if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$d))fail('Format tanggal salah',400);$q=db()->prepare('INSERT INTO libur(tgl,ket) VALUES(?,?) ON DUPLICATE KEY UPDATE ket=VALUES(ket)');$q->execute(array($d,substr(isset($input['ket'])?$input['ket']:'Libur',0,100)));json_out(array('ok'=>true),200); }
    if (preg_match('#^libur/(\d{4}-\d{2}-\d{2})$#',$route,$match)&&$method==='DELETE') { require_role($u,array('admin'));$q=db()->prepare('DELETE FROM libur WHERE tgl=?');$q->execute(array($match[1]));json_out(array('ok'=>true),200); }
    if ($route === 'export' && $method === 'GET') {
        require_role($u,array('admin','mentor'));
        $d=data_for_board($u,$_GET);
        $filename='Presensi_'.$d['bulan'].'.xlsx';
        header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        header('Content-Disposition: attachment; filename="'.$filename.'"');
        header('Cache-Control: no-store, no-cache, must-revalidate');
        echo make_attendance_xlsx($d); exit;
    }
    fail('Endpoint tidak ditemukan',404);
} catch (Throwable $e) {
    error_log('Presensi API: ' . $e->getMessage());
    fail('Server mengalami gangguan. Coba lagi. Jika masalah berlanjut, hubungi administrator.',500);
}
