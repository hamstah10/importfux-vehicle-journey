<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Platforms\AbstractMySQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/** Initial ImportFUX schema (MySQL 8 / MariaDB 10.6+). Generated once by backend/tools/gen_entities.py. */
final class Version20261128000000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Initial ImportFUX schema: all frontend data models, settings and single admin user';
    }

    public function up(Schema $schema): void
    {
        $this->abortIf(!$this->connection->getDatabasePlatform() instanceof AbstractMySQLPlatform, 'Diese Migration ist für MySQL/MariaDB geschrieben.');
        $this->addSql("CREATE TABLE vehicle (id VARCHAR(64) NOT NULL, brand VARCHAR(100) NOT NULL, model VARCHAR(150) NOT NULL, model_note VARCHAR(255) NOT NULL, chassis VARCHAR(50) NOT NULL, year INT DEFAULT NULL, vin VARCHAR(17) NOT NULL, origin_country VARCHAR(100) NOT NULL, target_country VARCHAR(100) NOT NULL, status VARCHAR(32) NOT NULL, mileage INT DEFAULT NULL, notes LONGTEXT NOT NULL, created_at VARCHAR(40) NOT NULL, updated_at VARCHAR(40) NOT NULL, server_updated_at DATETIME NOT NULL, PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE task (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, title VARCHAR(255) NOT NULL, category VARCHAR(100) NOT NULL, status VARCHAR(32) NOT NULL, priority VARCHAR(32) NOT NULL, notes LONGTEXT NOT NULL, sources LONGTEXT NOT NULL, planned_hours DOUBLE PRECISION DEFAULT NULL, actual_hours DOUBLE PRECISION DEFAULT NULL, cost DOUBLE PRECISION DEFAULT NULL, depends_on JSON NOT NULL, parent_id VARCHAR(64) DEFAULT NULL, is_final_check TINYINT(1) NOT NULL, check_result VARCHAR(32) NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_task_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE coding (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, ecu VARCHAR(150) NOT NULL, tool VARCHAR(150) NOT NULL, original_value LONGTEXT NOT NULL, target_value LONGTEXT NOT NULL, backup LONGTEXT NOT NULL, result VARCHAR(32) NOT NULL, entry_date VARCHAR(40) NOT NULL, notes LONGTEXT NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_coding_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE part (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, name VARCHAR(255) NOT NULL, oem_number VARCHAR(100) NOT NULL, supplier VARCHAR(150) NOT NULL, order_status VARCHAR(32) NOT NULL, quantity INT NOT NULL, unit_cost DOUBLE PRECISION DEFAULT NULL, notes LONGTEXT NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_part_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE cost_entry (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, label VARCHAR(255) NOT NULL, category VARCHAR(100) NOT NULL, amount DOUBLE PRECISION NOT NULL, entry_date VARCHAR(40) NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_cost_entry_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE document (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, name VARCHAR(255) NOT NULL, mime VARCHAR(150) NOT NULL, size_bytes INT NOT NULL, added_at VARCHAR(40) NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_document_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE history_entry (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, at_time VARCHAR(40) NOT NULL, entry_text LONGTEXT NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_history_entry_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE knowledge_entry (id VARCHAR(64) NOT NULL, title VARCHAR(255) NOT NULL, category VARCHAR(100) NOT NULL, content LONGTEXT NOT NULL, sources LONGTEXT NOT NULL, tags VARCHAR(500) NOT NULL, updated_at VARCHAR(40) NOT NULL, server_updated_at DATETIME NOT NULL, PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE task_template (id VARCHAR(64) NOT NULL, name VARCHAR(255) NOT NULL, description LONGTEXT NOT NULL, tasks JSON NOT NULL, server_updated_at DATETIME NOT NULL, PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE matrix_item (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, system_name VARCHAR(150) NOT NULL, current_state LONGTEXT NOT NULL, target_state LONGTEXT NOT NULL, need VARCHAR(32) NOT NULL, status VARCHAR(32) NOT NULL, source LONGTEXT NOT NULL, evidence LONGTEXT NOT NULL, task_ids JSON NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_matrix_item_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE inventory_item (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, kind VARCHAR(32) NOT NULL, label VARCHAR(255) NOT NULL, hardware VARCHAR(255) NOT NULL, software VARCHAR(255) NOT NULL, code_value VARCHAR(100) NOT NULL, notes LONGTEXT NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_inventory_item_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE before_after (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, system_name VARCHAR(150) NOT NULL, before_state LONGTEXT NOT NULL, after_state LONGTEXT NOT NULL, before_doc_id VARCHAR(64) NOT NULL, after_doc_id VARCHAR(64) NOT NULL, entry_date VARCHAR(40) NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_before_after_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE research_note (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, task_id VARCHAR(64) NOT NULL, title VARCHAR(255) NOT NULL, url VARCHAR(2048) NOT NULL, entry_date VARCHAR(40) NOT NULL, verification VARCHAR(32) NOT NULL, content LONGTEXT NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_research_note_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE tool_entry (id VARCHAR(64) NOT NULL, name VARCHAR(150) NOT NULL, manufacturer VARCHAR(150) NOT NULL, purpose LONGTEXT NOT NULL, version VARCHAR(100) NOT NULL, license VARCHAR(150) NOT NULL, notes LONGTEXT NOT NULL, server_updated_at DATETIME NOT NULL, PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE workspace (id VARCHAR(64) NOT NULL, phase VARCHAR(32) NOT NULL, checks JSON NOT NULL, plan_confirmed TINYINT(1) NOT NULL, plan_confirmed_at VARCHAR(40) NOT NULL, notes JSON NOT NULL, server_updated_at DATETIME NOT NULL, PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE research_template (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, name VARCHAR(255) NOT NULL, description LONGTEXT NOT NULL, approaches JSON NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_research_template_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE market_entry (id VARCHAR(64) NOT NULL, region VARCHAR(100) NOT NULL, area VARCHAR(150) NOT NULL, content LONGTEXT NOT NULL, source LONGTEXT NOT NULL, valid_until VARCHAR(40) NOT NULL, verification VARCHAR(32) NOT NULL, server_updated_at DATETIME NOT NULL, PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE diag_session (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, phase VARCHAR(32) NOT NULL, entry_date VARCHAR(40) NOT NULL, tool VARCHAR(150) NOT NULL, file_name VARCHAR(255) NOT NULL, doc_id VARCHAR(64) NOT NULL, excerpt LONGTEXT NOT NULL, notes LONGTEXT NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_diag_session_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE dtc (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, session_id VARCHAR(64) NOT NULL, phase VARCHAR(32) NOT NULL, code_value VARCHAR(20) NOT NULL, description LONGTEXT NOT NULL, ecu VARCHAR(150) NOT NULL, status VARCHAR(32) NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_dtc_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE check_item (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, area VARCHAR(150) NOT NULL, item_name VARCHAR(255) NOT NULL, result VARCHAR(32) NOT NULL, note LONGTEXT NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_check_item_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE chat_thread (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, messages JSON NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_chat_thread_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE vin_decode (id VARCHAR(64) NOT NULL, vehicle_id VARCHAR(64) NOT NULL, vin VARCHAR(17) NOT NULL, provider VARCHAR(100) NOT NULL, decoded_at VARCHAR(40) NOT NULL, fields JSON NOT NULL, applied_fields JSON NOT NULL, applied_at VARCHAR(40) NOT NULL, server_updated_at DATETIME NOT NULL, INDEX idx_vin_decode_vehicle (vehicle_id), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE app_settings (id INT NOT NULL, data JSON NOT NULL, server_updated_at DATETIME NOT NULL, PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
        $this->addSql("CREATE TABLE app_user (id INT AUTO_INCREMENT NOT NULL, username VARCHAR(180) NOT NULL, roles JSON NOT NULL, password VARCHAR(255) NOT NULL, created_at DATETIME NOT NULL, UNIQUE INDEX uniq_app_user_username (username), PRIMARY KEY(id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_unicode_ci`");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE app_user');
        $this->addSql('DROP TABLE app_settings');
        $this->addSql('DROP TABLE vin_decode');
        $this->addSql('DROP TABLE chat_thread');
        $this->addSql('DROP TABLE check_item');
        $this->addSql('DROP TABLE dtc');
        $this->addSql('DROP TABLE diag_session');
        $this->addSql('DROP TABLE market_entry');
        $this->addSql('DROP TABLE research_template');
        $this->addSql('DROP TABLE workspace');
        $this->addSql('DROP TABLE tool_entry');
        $this->addSql('DROP TABLE research_note');
        $this->addSql('DROP TABLE before_after');
        $this->addSql('DROP TABLE inventory_item');
        $this->addSql('DROP TABLE matrix_item');
        $this->addSql('DROP TABLE task_template');
        $this->addSql('DROP TABLE knowledge_entry');
        $this->addSql('DROP TABLE history_entry');
        $this->addSql('DROP TABLE document');
        $this->addSql('DROP TABLE cost_entry');
        $this->addSql('DROP TABLE part');
        $this->addSql('DROP TABLE coding');
        $this->addSql('DROP TABLE task');
        $this->addSql('DROP TABLE vehicle');
    }
}
