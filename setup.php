<?php
require_once __DIR__ . '/db.php';
header('Cache-Control: no-store, max-age=0');

$cfg = app_config();
$pdo = db();
$schemaPath = __DIR__ . '/database.sql';
$schema = file_get_contents($schemaPath);
if ($schema === false) { http_response_code(500); exit('File database.sql tidak ditemukan.'); }

// Buat tabel yang belum ada dan isi kalender tanpa menghapus data yang sudah tersimpan.
foreach (explode(';', $schema) as $statement) {
    if (trim($statement) !== '') $pdo->exec($statement);
}

// Akun lama dianggap sudah disetujui; pendaftaran baru menunggu keputusan admin.
$userColumns = $pdo->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'")->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('approval_status', $userColumns, true)) $pdo->exec('ALTER TABLE users ADD COLUMN approval_status TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER password_hash');
$userColumns = $pdo->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'")->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('tanggal_mulai', $userColumns, true)) $pdo->exec('ALTER TABLE users ADD COLUMN tanggal_mulai DATE DEFAULT NULL AFTER mentor_id');
if (!in_array('tanggal_selesai', $userColumns, true)) $pdo->exec('ALTER TABLE users ADD COLUMN tanggal_selesai DATE DEFAULT NULL AFTER tanggal_mulai');

// Pisahkan namespace username berdasarkan role agar peserta bernama "admin" tetap peserta.
$uniqueIndexes = $pdo->query("SELECT INDEX_NAME,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',') AS index_columns FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND NON_UNIQUE=0 GROUP BY INDEX_NAME")->fetchAll();
$hasRoleUsernameIndex = false;
foreach ($uniqueIndexes as $index) {
    if ($index['index_columns'] === 'username,role') $hasRoleUsernameIndex = true;
    if ($index['index_columns'] === 'username') {
        $indexName = str_replace('`','``',$index['INDEX_NAME']);
        $pdo->exec('ALTER TABLE users DROP INDEX `' . $indexName . '`');
    }
}
if (!$hasRoleUsernameIndex) $pdo->exec('ALTER TABLE users ADD UNIQUE KEY uq_users_username_role (username,role)');

// Tambahkan penyimpanan lampiran izin/sakit ke database lama tanpa menghapus data.
$absenColumns = $pdo->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='absen'")->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('lampiran', $absenColumns, true)) $pdo->exec('ALTER TABLE absen ADD COLUMN lampiran VARCHAR(255) DEFAULT NULL');
if (!in_array('lampiran_nama', $absenColumns, true)) $pdo->exec('ALTER TABLE absen ADD COLUMN lampiran_nama VARCHAR(255) DEFAULT NULL');

$roleColumn = $pdo->query("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='role'")->fetchColumn();
if (is_string($roleColumn) && strpos($roleColumn, "'mentor'") === false) $pdo->exec("ALTER TABLE users MODIFY role ENUM('peserta','admin','mentor') NOT NULL");
$mentorColumns = $pdo->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mentors'")->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('user_id', $mentorColumns, true)) $pdo->exec('ALTER TABLE mentors ADD COLUMN user_id INT UNSIGNED DEFAULT NULL');
$mentorAccountIndex = (int)$pdo->query("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mentors' AND INDEX_NAME='uq_mentors_user'")->fetchColumn();
if (!$mentorAccountIndex) $pdo->exec('ALTER TABLE mentors ADD UNIQUE KEY uq_mentors_user (user_id)');
// Keep accounts from the older mentor-login version and attach them to mentor profiles.
$pdo->exec("UPDATE mentors m JOIN users u ON u.id=m.id AND u.role='mentor' SET m.user_id=u.id WHERE m.user_id IS NULL");
$pdo->exec("INSERT INTO mentors(nama,created,user_id) SELECT u.nama,u.created,u.id FROM users u LEFT JOIN mentors m ON m.user_id=u.id WHERE u.role='mentor' AND m.id IS NULL");

$mentorForeignKeys = $pdo->query("SELECT CONSTRAINT_NAME,REFERENCED_TABLE_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='mentor_id' AND REFERENCED_TABLE_NAME IS NOT NULL")->fetchAll();
foreach ($mentorForeignKeys as $foreignKey) {
    if ($foreignKey['REFERENCED_TABLE_NAME'] === 'users') {
        $constraint = str_replace('`','``',$foreignKey['CONSTRAINT_NAME']);
        $pdo->exec('ALTER TABLE users DROP FOREIGN KEY `' . $constraint . '`');
    }
}
$hasMentorForeignKey = (int)$pdo->query("SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='mentor_id' AND REFERENCED_TABLE_NAME='mentors'")->fetchColumn();
$pdo->exec('UPDATE users u LEFT JOIN mentors m ON m.id=u.mentor_id SET u.mentor_id=NULL WHERE u.mentor_id IS NOT NULL AND m.id IS NULL');
if (!$hasMentorForeignKey) $pdo->exec('ALTER TABLE users ADD CONSTRAINT fk_users_mentor FOREIGN KEY (mentor_id) REFERENCES mentors(id) ON DELETE SET NULL');

$admin = $pdo->query("SELECT id,username,nama FROM users WHERE role='admin' ORDER BY id ASC LIMIT 1")->fetch();
$message = '';
$success = false;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $key = isset($_POST['setup_key']) ? (string)$_POST['setup_key'] : '';
    $username = strtolower(trim(isset($_POST['username']) ? $_POST['username'] : ''));
    $name = trim(isset($_POST['nama']) ? $_POST['nama'] : 'Administrator');
    $password = isset($_POST['password']) ? (string)$_POST['password'] : '';
    $configKey = isset($cfg['setup_key']) ? (string)$cfg['setup_key'] : '';

    if ($configKey === '' || strpos($configKey, 'GANTI_') === 0 || strlen($configKey) < 16 || !hash_equals($configKey, $key)) {
        $message = 'Kunci setup salah atau belum diatur. Periksa SETUP_KEY di environment atau konfigurasi server.';
    } elseif ($username === '' || strlen($username) > 80 || $name === '' || strlen($name) > 160 || strlen($password) < 6 || strlen($password) > 256) {
        $message = 'Nama dan username wajib diisi. Username maksimal 80 karakter; password harus 6 sampai 256 karakter.';
    } else {
        if ($admin) {
            $check = $pdo->prepare("SELECT id FROM users WHERE username=? AND role IN ('admin','mentor') AND id<>?");
            $check->execute(array($username,(int)$admin['id']));
        } else {
            $check = $pdo->prepare("SELECT id FROM users WHERE username=? AND role IN ('admin','mentor')");
            $check->execute(array($username));
        }
        if ($check->fetch()) {
            $message = 'Username sudah dipakai akun lain.';
        } elseif ($admin) {
            $update = $pdo->prepare("UPDATE users SET username=?,nama=?,password_hash=? WHERE id=? AND role='admin'");
            $update->execute(array($username,$name,password_hash($password,PASSWORD_DEFAULT),(int)$admin['id']));
            $deleteSessions = $pdo->prepare('DELETE FROM sessions WHERE user_id=?');
            $deleteSessions->execute(array((int)$admin['id']));
            $message = 'Password admin berhasil direset. Login lagi dengan password baru, lalu hapus setup.php dari hosting.';
            $success = true;
        } else {
            $insert = $pdo->prepare("INSERT INTO users(username,nama,role,password_hash,created) VALUES(?,?,'admin',?,?)");
            $insert->execute(array($username,$name,password_hash($password,PASSWORD_DEFAULT),date('Y-m-d')));
            $message = 'Admin berhasil dibuat. Username: ' . $username . '. Password tidak ditampilkan lagi.';
            $success = true;
        }
    }
}
?><!doctype html>
<html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Setup Presensi</title>
<body style="font:16px system-ui;max-width:480px;margin:40px auto;padding:16px">
<h1><?= $admin ? 'Reset akun admin Presensi' : 'Setup admin Presensi' ?></h1>
<p>Database sudah disiapkan tanpa menghapus data lama. Password boleh berupa angka saja, huruf saja, atau gabungan.</p>
<?php if ($message !== ''): ?><p><?=htmlspecialchars($message, ENT_QUOTES, 'UTF-8')?></p><?php endif; ?>
<?php if (!$success): ?>
<form method="post">
  <label>SETUP_KEY<br><input name="setup_key" required autocomplete="off"></label>
  <p><label>Nama admin<br><input name="nama" value="<?=htmlspecialchars($admin ? $admin['nama'] : 'Administrator', ENT_QUOTES, 'UTF-8')?>" required></label></p>
  <p><label>Username admin<br><input name="username" value="<?=htmlspecialchars($admin ? $admin['username'] : 'admin', ENT_QUOTES, 'UTF-8')?>" required autocomplete="username"></label></p>
  <p><label>Password admin baru<br><input type="password" name="password" minlength="6" maxlength="256" required autocomplete="new-password"></label><br><small>Gunakan minimal 6 karakter. Password tidak ditampilkan ulang.</small></p>
  <button type="submit"><?= $admin ? 'Reset password admin' : 'Buat admin' ?></button>
</form>
<?php else: ?><p><?= $admin ? 'Reset berhasil. Hapus file setup.php dari hosting sekarang.' : 'Admin berhasil dibuat. Hapus file setup.php dari hosting sekarang.' ?></p><?php endif; ?>
</body></html>
