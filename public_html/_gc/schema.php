<?php
/** Creates the tables. Works on MySQL/MariaDB (hosting) and SQLite (local testing). */
declare(strict_types=1);

function create_schema(PDO $pdo, string $driver): void {
    $ai = $driver === 'sqlite' ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY';
    $text = $driver === 'sqlite' ? 'TEXT' : 'LONGTEXT';
    $eng = $driver === 'sqlite' ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $stmts = [
        "CREATE TABLE IF NOT EXISTS users (
            id $ai,
            email VARCHAR(190) NOT NULL UNIQUE,
            name VARCHAR(190) NOT NULL,
            role VARCHAR(40) NOT NULL DEFAULT '',
            level INT NOT NULL DEFAULT 0,
            active INT NOT NULL DEFAULT 1,
            sysadmin INT NOT NULL DEFAULT 0,
            local_hash VARCHAR(255) NULL,
            ms_oid VARCHAR(64) NULL,
            created_at BIGINT NOT NULL DEFAULT 0,
            last_login BIGINT NULL
        )$eng",
        "CREATE TABLE IF NOT EXISTS docs (
            coll VARCHAR(40) NOT NULL,
            id VARCHAR(200) NOT NULL,
            data $text NOT NULL,
            updated_at BIGINT NOT NULL,
            updated_by INT NOT NULL DEFAULT 0,
            deleted INT NOT NULL DEFAULT 0,
            PRIMARY KEY (coll, id)
        )$eng",
        "CREATE INDEX " . ($driver === 'sqlite' ? 'IF NOT EXISTS ' : '') . "docs_updated ON docs (updated_at)",
        "CREATE TABLE IF NOT EXISTS settings (k VARCHAR(80) NOT NULL PRIMARY KEY, v $text NOT NULL)$eng",
        "CREATE TABLE IF NOT EXISTS audit (
            id $ai,
            at BIGINT NOT NULL,
            user_id INT NOT NULL DEFAULT 0,
            action VARCHAR(40) NOT NULL,
            coll VARCHAR(40) NOT NULL DEFAULT '',
            doc_id VARCHAR(200) NOT NULL DEFAULT '',
            detail VARCHAR(1000) NOT NULL DEFAULT '',
            ip VARCHAR(45) NOT NULL DEFAULT ''
        )$eng",
        "CREATE TABLE IF NOT EXISTS login_attempts (id $ai, k VARCHAR(255) NOT NULL, at BIGINT NOT NULL)$eng",
        "CREATE TABLE IF NOT EXISTS ai_calls (id $ai, user_id INT NOT NULL, at BIGINT NOT NULL, ok INT NOT NULL DEFAULT 1)$eng",
    ];
    foreach ($stmts as $s) {
        try { $pdo->exec($s); } catch (PDOException $e) { if (stripos($e->getMessage(), 'Duplicate key name') === false) throw $e; }
    }
}
