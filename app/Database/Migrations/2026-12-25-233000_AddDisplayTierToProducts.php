<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

// Gemini-F7_2026-12-25 START
class AddDisplayTierToProducts extends Migration
{
    public function up()
    {
        $col = $this->db->query("SHOW COLUMNS FROM `products` LIKE 'display_tier'")->getRowArray();
        if (!$col) {
            $this->db->query(
                "ALTER TABLE `products` ADD COLUMN `display_tier` ENUM('top_pick', 'premium', 'choosen') NULL DEFAULT NULL AFTER `is_featured`"
            );
        }

        $indexes = [
            'idx_products_display_tier'        => '(`display_tier`)',
            'idx_products_created_at'          => '(`created_at`)',
            'idx_products_status_tier_created' => '(`status`, `display_tier`, `created_at`)',
        ];

        foreach ($indexes as $idxName => $colsSql) {
            $exists = $this->db->query("SHOW INDEX FROM `products` WHERE Key_name = " . $this->db->escape($idxName))->getRowArray();
            if (!$exists) {
                $this->db->query("ALTER TABLE `products` ADD INDEX `{$idxName}` {$colsSql}");
            }
        }

        $now = date('Y-m-d H:i:s');
        $defaults = [
            'top_picks_limit' => '5',
            'choosen_limit'   => '3',
        ];

        foreach ($defaults as $key => $val) {
            $existing = $this->db->table('system_settings')->where('setting_key', $key)->countAllResults();
            if ($existing === 0) {
                $this->db->table('system_settings')->insert([
                    'setting_key'   => $key,
                    'setting_value' => $val,
                    'updated_at'    => $now,
                ]);
            }
        }
    }

    public function down()
    {
        $this->db->table('system_settings')
            ->whereIn('setting_key', ['top_picks_limit', 'choosen_limit'])
            ->delete();

        foreach (['idx_products_status_tier_created', 'idx_products_created_at', 'idx_products_display_tier'] as $idxName) {
            $exists = $this->db->query("SHOW INDEX FROM `products` WHERE Key_name = " . $this->db->escape($idxName))->getRowArray();
            if ($exists) {
                $this->db->query("ALTER TABLE `products` DROP INDEX `{$idxName}`");
            }
        }

        $col = $this->db->query("SHOW COLUMNS FROM `products` LIKE 'display_tier'")->getRowArray();
        if ($col) {
            $this->db->query("ALTER TABLE `products` DROP COLUMN `display_tier`");
        }
    }
}
// Gemini-F7_2026-12-25 END
