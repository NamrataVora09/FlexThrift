<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

// Gemini-F2_2026-11-28 START
class ModifyAllowedLocationsForMaster extends Migration
{
    public function up()
    {
        $db = $this->db;

        // Defensive creation if allowed_locations does not yet exist in the target database
        if (!$db->tableExists('allowed_locations')) {
            $this->forge->addField([
                'id' => [
                    'type'           => 'INT',
                    'constraint'     => 11,
                    'unsigned'       => true,
                    'auto_increment' => true,
                ],
                'country' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 100,
                    'null'       => false,
                    'default'    => 'India',
                ],
                'pin_code' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 10,
                    'null'       => true,
                    'default'    => null,
                ],
                'city' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 100,
                    'null'       => false,
                ],
                'state' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 100,
                    'null'       => false,
                ],
                'is_active' => [
                    'type'       => 'TINYINT',
                    'constraint' => 1,
                    'default'    => 1,
                ],
                'created_at' => [
                    'type' => 'DATETIME',
                    'null' => true,
                ],
            ]);
            $this->forge->addKey('id', true);
            $this->forge->addKey(['is_active', 'country', 'state', 'city'], false, false, 'idx_allowed_locations_lookup');
            $this->forge->createTable('allowed_locations');
            return;
        }

        // Allow NULL pin_code so state/city master entries do not require a PIN code
        if ($db->fieldExists('pin_code', 'allowed_locations')) {
            $this->forge->modifyColumn('allowed_locations', [
                'pin_code' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 10,
                    'null'       => true,
                    'default'    => null,
                ],
            ]);
        }

        // Add country column defaulting to 'India' after id
        if (!$db->fieldExists('country', 'allowed_locations')) {
            $this->forge->addColumn('allowed_locations', [
                'country' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 100,
                    'null'       => false,
                    'default'    => 'India',
                    'after'      => 'id',
                ],
            ]);
        }

        // Add composite index for fast master dropdown queries & deduplication lookups
        $idx = $db->query("SHOW INDEX FROM `allowed_locations` WHERE Key_name = 'idx_allowed_locations_lookup'")->getResultArray();
        if (empty($idx)) {
            $db->query("ALTER TABLE `allowed_locations` ADD INDEX `idx_allowed_locations_lookup` (`is_active`, `country`, `state`, `city`)");
        }
    }

    public function down()
    {
        $db = $this->db;
        if (!$db->tableExists('allowed_locations')) {
            return;
        }

        $idx = $db->query("SHOW INDEX FROM `allowed_locations` WHERE Key_name = 'idx_allowed_locations_lookup'")->getResultArray();
        if (!empty($idx)) {
            $db->query("ALTER TABLE `allowed_locations` DROP INDEX `idx_allowed_locations_lookup`");
        }

        if ($db->fieldExists('country', 'allowed_locations')) {
            $this->forge->dropColumn('allowed_locations', 'country');
        }

        if ($db->fieldExists('pin_code', 'allowed_locations')) {
            $db->query("UPDATE `allowed_locations` SET `pin_code` = '' WHERE `pin_code` IS NULL");
            $this->forge->modifyColumn('allowed_locations', [
                'pin_code' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 10,
                    'null'       => false,
                ],
            ]);
        }
    }
}
// Gemini-F2_2026-11-28 END
