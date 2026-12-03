<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

// Gemini-F4_2026-11-28 START
class AddProductDetailSectionsToProducts extends Migration
{
    public function up()
    {
        $fields = [
            'inclusions' => [
                'type' => 'TEXT',
                'null' => true,
                'after' => 'description',
            ],
            'exclusions' => [
                'type' => 'TEXT',
                'null' => true,
                'after' => 'inclusions',
            ],
            'defects_declarations' => [
                'type' => 'TEXT',
                'null' => true,
                'after' => 'exclusions',
            ],
        ];

        $toAdd = [];
        foreach ($fields as $col => $def) {
            if (!$this->db->fieldExists($col, 'products')) {
                $toAdd[$col] = $def;
            }
        }

        if (!empty($toAdd)) {
            $this->forge->addColumn('products', $toAdd);
        }
    }

    public function down()
    {
        foreach (['defects_declarations', 'exclusions', 'inclusions'] as $col) {
            if ($this->db->fieldExists($col, 'products')) {
                $this->forge->dropColumn('products', $col);
            }
        }
    }
}
// Gemini-F4_2026-11-28 END
