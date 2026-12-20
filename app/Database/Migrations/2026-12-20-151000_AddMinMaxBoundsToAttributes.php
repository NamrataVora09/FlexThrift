<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

// Gemini-B6_2026-12-20 START
/**
 * Add optional min_value and max_value bounds to attributes for logical numeric
 * measurements (e.g. Height, Chest/Bust) and safe browse slider ranges.
 */
class AddMinMaxBoundsToAttributes extends Migration
{
    public function up()
    {
        if (!$this->db->tableExists('attributes')) {
            return;
        }

        $fieldsToAdd = [];
        if (!$this->db->fieldExists('min_value', 'attributes')) {
            $fieldsToAdd['min_value'] = [
                'type' => 'DECIMAL',
                'constraint' => '10,2',
                'null' => true,
                'default' => null,
                'after' => 'placeholder',
            ];
        }
        if (!$this->db->fieldExists('max_value', 'attributes')) {
            $fieldsToAdd['max_value'] = [
                'type' => 'DECIMAL',
                'constraint' => '10,2',
                'null' => true,
                'default' => null,
                'after' => 'min_value',
            ];
        }

        if (!empty($fieldsToAdd)) {
            $this->forge->addColumn('attributes', $fieldsToAdd);
        }

        // Populate sensible initial measurement bounds for existing numeric attributes
        // that do not yet have explicit min_value / max_value configured.
        $rows = $this->db->table('attributes')
            ->whereIn('type', ['number', 'numeric', 'integer', 'range'])
            ->get()
            ->getResultArray();

        $defaultsByKeyword = [
            'height' => [12, 96],
            'chest' => [18, 70],
            'bust' => [18, 70],
            'waist' => [18, 65],
            'hip' => [20, 75],
            'inseam' => [10, 48],
            'sleeve' => [3, 40],
            'shoulder' => [8, 36],
        ];

        $now = date('Y-m-d H:i:s');
        foreach ($rows as $attr) {
            if ($attr['min_value'] !== null || $attr['max_value'] !== null) {
                continue;
            }
            $nameLower = strtolower(trim((string) ($attr['name'] ?? '')));
            foreach ($defaultsByKeyword as $keyword => [$min, $max]) {
                if (str_contains($nameLower, $keyword)) {
                    $this->db->table('attributes')
                        ->where('id', $attr['id'])
                        ->update([
                            'min_value' => $min,
                            'max_value' => $max,
                            'updated_at' => $now,
                        ]);
                    break;
                }
            }
        }
    }

    public function down()
    {
        if (!$this->db->tableExists('attributes')) {
            return;
        }
        if ($this->db->fieldExists('max_value', 'attributes')) {
            $this->forge->dropColumn('attributes', 'max_value');
        }
        if ($this->db->fieldExists('min_value', 'attributes')) {
            $this->forge->dropColumn('attributes', 'min_value');
        }
    }
}
// Gemini-B6_2026-12-20 END
