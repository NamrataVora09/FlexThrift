<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

// Gemini-F5_2026-12-15 START
class AddGa4Settings extends Migration
{
    public function up()
    {
        $db = \Config\Database::connect();
        $defaults = [
            'ga4_enabled' => '0',
            'ga4_measurement_id' => '',
        ];

        foreach ($defaults as $key => $value) {
            $exists = $db->table('system_settings')->where('setting_key', $key)->countAllResults();
            if (!$exists) {
                $db->table('system_settings')->insert([
                    'setting_key'   => $key,
                    'setting_value' => $value,
                    'updated_at'    => date('Y-m-d H:i:s'),
                ]);
            }
        }
    }

    public function down()
    {
        $db = \Config\Database::connect();
        $db->table('system_settings')->whereIn('setting_key', ['ga4_enabled', 'ga4_measurement_id'])->delete();
    }
}
// Gemini-F5_2026-12-15 END
