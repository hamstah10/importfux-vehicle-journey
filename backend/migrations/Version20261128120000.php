<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/** Phase 7: customers (synced record), vehicle.customer_id, vehicle-data requests (intake_*). Additive only. */
final class Version20261128120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Kunden, Fahrzeug-Kundenzuordnung und externe Fahrzeugdatenanfragen';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE customer (id VARCHAR(64) NOT NULL, server_updated_at DATETIME NOT NULL, name VARCHAR(150) NOT NULL, company VARCHAR(150) NOT NULL, email VARCHAR(254) NOT NULL, phone VARCHAR(50) NOT NULL, notes LONGTEXT NOT NULL, created_at VARCHAR(40) NOT NULL, updated_at VARCHAR(40) NOT NULL, PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`');
        $this->addSql('CREATE TABLE intake_audit (id VARCHAR(36) NOT NULL, request_id VARCHAR(36) NOT NULL, at_time DATETIME NOT NULL, actor VARCHAR(16) NOT NULL, action VARCHAR(64) NOT NULL, detail JSON NOT NULL, INDEX idx_intake_audit_request (request_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`');
        $this->addSql('CREATE TABLE intake_mail (id VARCHAR(36) NOT NULL, request_id VARCHAR(36) NOT NULL, kind VARCHAR(16) NOT NULL, recipient VARCHAR(254) NOT NULL, subject VARCHAR(255) NOT NULL, status VARCHAR(24) NOT NULL, error_message VARCHAR(500) NOT NULL, sent_at DATETIME NOT NULL, INDEX idx_intake_mail_request (request_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`');
        $this->addSql('CREATE TABLE intake_request (id VARCHAR(36) NOT NULL, customer_id VARCHAR(64) NOT NULL, vehicles JSON NOT NULL, token_hash VARCHAR(64) DEFAULT NULL, token_issued_at DATETIME DEFAULT NULL, base_status VARCHAR(16) NOT NULL, expiry_days INT NOT NULL, expires_at DATETIME DEFAULT NULL, invite_subject VARCHAR(255) NOT NULL, invite_body LONGTEXT NOT NULL, reminder_subject VARCHAR(255) NOT NULL, reminder_body LONGTEXT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, completed_at DATETIME DEFAULT NULL, revoked_at DATETIME DEFAULT NULL, INDEX idx_intake_request_customer (customer_id), UNIQUE INDEX uniq_intake_request_token (token_hash), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`');
        $this->addSql('CREATE TABLE intake_submission (id VARCHAR(36) NOT NULL, request_id VARCHAR(36) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, field_values JSON NOT NULL, state VARCHAR(16) NOT NULL, saved_at DATETIME DEFAULT NULL, submitted_at DATETIME DEFAULT NULL, review JSON NOT NULL, UNIQUE INDEX uniq_intake_submission (request_id, vehicle_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`');
        $this->addSql('CREATE TABLE intake_upload (id VARCHAR(36) NOT NULL, request_id VARCHAR(36) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, kind VARCHAR(16) NOT NULL, file_name VARCHAR(255) NOT NULL, mime VARCHAR(100) NOT NULL, size_bytes INT NOT NULL, uploaded_at DATETIME NOT NULL, adopted_doc_id VARCHAR(64) NOT NULL, INDEX idx_intake_upload_request (request_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`');
        $this->addSql('ALTER TABLE vehicle ADD customer_id VARCHAR(64) NOT NULL DEFAULT \'\'');
        $this->addSql('ALTER TABLE vehicle ALTER customer_id DROP DEFAULT');
    }

    public function down(Schema $schema): void
    {
        // removes customer data and requests – only for a rollback right after the update (back up first)
        $this->addSql('DROP TABLE customer');
        $this->addSql('DROP TABLE intake_audit');
        $this->addSql('DROP TABLE intake_mail');
        $this->addSql('DROP TABLE intake_request');
        $this->addSql('DROP TABLE intake_submission');
        $this->addSql('DROP TABLE intake_upload');
        $this->addSql('ALTER TABLE vehicle DROP customer_id');
    }
}
