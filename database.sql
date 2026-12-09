CREATE TABLE IF NOT EXISTS mentors (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(160) NOT NULL,
  created DATE NOT NULL,
  user_id INT UNSIGNED DEFAULT NULL,
  UNIQUE KEY uq_mentors_user (user_id),
  INDEX idx_mentors_nama (nama)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL,
  nama VARCHAR(160) NOT NULL,
  role ENUM('peserta','admin','mentor') NOT NULL,
  password_hash VARCHAR(255) DEFAULT NULL,
  approval_status TINYINT UNSIGNED NOT NULL DEFAULT 1,
  status VARCHAR(30) DEFAULT NULL,
  instansi VARCHAR(180) DEFAULT NULL,
  mentor_id INT UNSIGNED DEFAULT NULL,
  tanggal_mulai DATE DEFAULT NULL,
  tanggal_selesai DATE DEFAULT NULL,
  created DATE NOT NULL,
  UNIQUE KEY uq_users_username_role (username, role),
  INDEX idx_users_role_mentor (role, mentor_id),
  CONSTRAINT fk_users_mentor FOREIGN KEY (mentor_id) REFERENCES mentors(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  token CHAR(64) NOT NULL PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sessions_user (user_id),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key CHAR(64) NOT NULL PRIMARY KEY,
  failures TINYINT UNSIGNED NOT NULL DEFAULT 0,
  window_started DATETIME NOT NULL,
  locked_until DATETIME DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS absen (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  mentor_id INT UNSIGNED DEFAULT NULL,
  tgl DATE NOT NULL,
  masuk TIME DEFAULT NULL,
  pulang TIME DEFAULT NULL,
  status VARCHAR(20) DEFAULT NULL,
  ket VARCHAR(200) DEFAULT NULL,
  lok VARCHAR(30) DEFAULT NULL,
  foto_masuk VARCHAR(255) DEFAULT NULL,
  foto_pulang VARCHAR(255) DEFAULT NULL,
  lampiran VARCHAR(255) DEFAULT NULL,
  lampiran_nama VARCHAR(255) DEFAULT NULL,
  UNIQUE KEY uq_absen_user_tgl (user_id, tgl),
  INDEX idx_absen_tgl (tgl),
  INDEX idx_absen_mentor_tgl (mentor_id, tgl),
  CONSTRAINT fk_absen_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS libur (
  tgl DATE NOT NULL PRIMARY KEY,
  ket VARCHAR(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sop (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  judul VARCHAR(160) NOT NULL,
  isi MEDIUMTEXT NOT NULL,
  diperbarui TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sop_judul (judul)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO libur (tgl,ket) VALUES
('2026-01-01','Tahun Baru'),('2026-01-16','Isra Miraj'),('2026-02-16','Cuti Imlek'),('2026-02-17','Imlek'),
('2026-03-18','Cuti Nyepi'),('2026-03-19','Nyepi'),('2026-03-20','Cuti Idul Fitri'),('2026-03-21','Idul Fitri'),
('2026-03-22','Idul Fitri'),('2026-03-23','Cuti Idul Fitri'),('2026-03-24','Cuti Idul Fitri'),('2026-04-03','Wafat Isa Almasih'),
('2026-04-05','Paskah'),('2026-05-01','Hari Buruh'),('2026-05-14','Kenaikan Isa Almasih'),('2026-05-15','Cuti Kenaikan'),
('2026-05-27','Idul Adha'),('2026-05-28','Cuti Idul Adha'),('2026-05-31','Waisak'),('2026-06-01','Hari Pancasila'),
('2026-06-16','Tahun Baru Islam'),('2026-08-17','Kemerdekaan RI'),('2026-08-25','Maulid Nabi'),('2026-12-24','Cuti Natal'),('2026-12-25','Natal');
