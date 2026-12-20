<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

// Gemini-B3_2026-12-20 START
/**
 * Complete SEO defaults (30-65 char titles, 80-165 char descriptions, keywords)
 * for core public marketplace pages without overwriting existing optimized entries.
 */
class UpdatePublicSeoDefaults extends Migration
{
    private function needsTitleUpdate(?string $val): bool
    {
        $len = mb_strlen(trim((string) $val));
        return $len < 30 || $len > 65;
    }

    private function needsDescUpdate(?string $val): bool
    {
        $len = mb_strlen(trim((string) $val));
        return $len < 80 || $len > 165;
    }

    private function buildCmsTitle(string $cmsTitle): string
    {
        $candidate = trim($cmsTitle) . ' | Luxury Fashion Rental & Thrift — FlexThrift';
        if (mb_strlen($candidate) <= 65 && mb_strlen($candidate) >= 30) {
            return $candidate;
        }
        $short = trim($cmsTitle) . ' — FlexThrift Luxury Fashion Platform';
        if (mb_strlen($short) >= 30 && mb_strlen($short) <= 65) {
            return $short;
        }
        return mb_substr(trim($cmsTitle) . ' — FlexThrift Fashion Rental & Marketplace', 0, 62);
    }

    private function buildCmsDescription(string $cmsTitle, string $content): string
    {
        $plain = trim((string) preg_replace('/\s+/', ' ', strip_tags($content)));
        if (mb_strlen($plain) >= 80 && mb_strlen($plain) <= 165) {
            return $plain;
        }
        if (mb_strlen($plain) > 165) {
            return mb_substr($plain, 0, 160) . '...';
        }
        return mb_substr(
            "Read {$cmsTitle} on FlexThrift — India's trusted luxury & pre-loved fashion marketplace for designer rentals, buying, and selling.",
            0,
            160
        );
    }

    private function rebrandToFlexThrift(?string $val): string
    {
        $str = (string) $val;
        if ($str === '') {
            return '';
        }
        return str_ireplace(
            ['support@flexmarket.com', 'info@flexmarket.com', 'noreply@flexmarket.com', 'flexmarket.com', 'FlexMarket', 'Flex Market', 'flexmarket'],
            ['support@flexthrift.in', 'info@flexthrift.in', 'noreply@flexthrift.in', 'flexthrift.in', 'FlexThrift', 'FlexThrift', 'flexthrift'],
            $str
        );
    }

    public function up()
    {
        if (!$this->db->tableExists('seo_settings')) {
            return;
        }

        $now = date('Y-m-d H:i:s');
        $table = $this->db->table('seo_settings');

        // Rebrand any existing seo_settings rows from FlexMarket / flexmarket.com to FlexThrift / flexthrift.in
        $allSeoRows = $this->db->table('seo_settings')->get()->getResultArray();
        foreach ($allSeoRows as $row) {
            $rebranded = [];
            foreach (['title', 'meta_description', 'meta_keywords', 'og_title', 'og_description'] as $col) {
                $orig = (string) ($row[$col] ?? '');
                $fixed = $this->rebrandToFlexThrift($orig);
                if ($fixed !== $orig) {
                    $rebranded[$col] = $fixed;
                }
            }
            if (!empty($rebranded)) {
                $rebranded['updated_at'] = $now;
                $this->db->table('seo_settings')->where('id', $row['id'])->update($rebranded);
            }
        }

        // Rebrand site_name / smtp defaults in system_settings if still set to FlexMarket / Flex Market
        if ($this->db->tableExists('system_settings')) {
            $sysRows = $this->db->table('system_settings')
                ->whereIn('setting_key', ['site_name', 'smtp_from_name', 'smtp_from_email', 'support_email'])
                ->get()
                ->getResultArray();
            foreach ($sysRows as $sr) {
                $orig = (string) ($sr['setting_value'] ?? '');
                $fixed = $this->rebrandToFlexThrift($orig);
                if ($fixed !== $orig) {
                    $this->db->table('system_settings')->where('id', $sr['id'])->update([
                        'setting_value' => $fixed,
                    ]);
                }
            }
        }

        // Normalize legacy /browse route to actual public route /buyer/browse
        $legacyBrowse = $table->where('page_key', 'browse')->get()->getRowArray();
        if ($legacyBrowse && ($legacyBrowse['route'] ?? '') === '/browse') {
            $table->where('id', $legacyBrowse['id'])->update([
                'route' => '/buyer/browse',
                'updated_at' => $now,
            ]);
        }

        $corePublicDefaults = [
            [
                'page_key' => 'home',
                'page_name' => 'Home',
                'route' => '/',
                'title' => 'FlexThrift — Rent & Buy Luxury Designer Fashion Online',
                'meta_description' => 'Discover FlexThrift, India\'s curated marketplace to rent or buy verified designer lehengas, sarees, gowns, and pre-loved luxury fashion at smart prices.',
                'meta_keywords' => 'flexthrift, rent designer wear, buy preloved fashion, luxury rental india, thrift luxury clothing, wedding lehenga rental',
                'og_title' => 'FlexThrift — Rent & Buy Luxury Designer Fashion Online',
                'og_description' => 'Rent or buy verified designer outfits and pre-loved luxury fashion across India on FlexThrift.',
            ],
            [
                'page_key' => 'browse',
                'page_name' => 'Browse Products',
                'route' => '/buyer/browse',
                'title' => 'Browse Designer Fashion to Rent & Buy — FlexThrift',
                'meta_description' => 'Explore curated designer wear, bridal lehengas, ethnic outfits, and pre-loved luxury fashion available for rent or direct purchase across India.',
                'meta_keywords' => 'browse fashion, rent lehenga, preloved designer clothes, buy thrift fashion, flexthrift marketplace, luxury outfits india',
                'og_title' => 'Browse Designer Fashion to Rent & Buy — FlexThrift',
                'og_description' => 'Filter verified designer outfits by city, price, size, brand, and rental or purchase options on FlexThrift.',
            ],
            [
                'page_key' => 'register',
                'page_name' => 'Register / Create Account',
                'route' => '/register',
                'title' => 'Join FlexThrift — Sign Up to Buy, Rent or Sell Fashion',
                'meta_description' => 'Create your free FlexThrift account to rent designer outfits, shop authenticated pre-loved fashion, or earn by listing pieces from your wardrobe.',
                'meta_keywords' => 'flexthrift register, sign up flexthrift, sell designer clothes india, rent outfits online, join flexthrift',
                'og_title' => 'Join FlexThrift — Sign Up to Buy, Rent or Sell Fashion',
                'og_description' => 'Create an account on FlexThrift to rent designer looks, buy pre-loved fashion, or list your wardrobe.',
            ],
        ];

        // Ensure core public routes exist and have valid SEO lengths
        foreach ($corePublicDefaults as $def) {
            $existing = $this->db->table('seo_settings')->where('page_key', $def['page_key'])->get()->getRowArray();
            if (!$existing) {
                $this->db->table('seo_settings')->insert(array_merge($def, [
                    'created_at' => $now,
                    'updated_at' => $now,
                ]));
                continue;
            }

            $upd = [];
            if ($this->needsTitleUpdate($existing['title'] ?? '')) {
                $upd['title'] = $def['title'];
            }
            if ($this->needsDescUpdate($existing['meta_description'] ?? '')) {
                $upd['meta_description'] = $def['meta_description'];
            }
            if (trim((string) ($existing['meta_keywords'] ?? '')) === '') {
                $upd['meta_keywords'] = $def['meta_keywords'];
            }
            if (trim((string) ($existing['og_title'] ?? '')) === '') {
                $upd['og_title'] = $def['og_title'];
            }
            if (trim((string) ($existing['og_description'] ?? '')) === '') {
                $upd['og_description'] = $def['og_description'];
            }
            if (!empty($upd)) {
                $upd['updated_at'] = $now;
                $this->db->table('seo_settings')->where('id', $existing['id'])->update($upd);
            }
        }

        // Complete any active CMS pages (About, Contact, Process, Policies, etc.)
        if ($this->db->tableExists('cms_pages')) {
            $cmsPages = $this->db->table('cms_pages')->where('status', 'active')->get()->getResultArray();
            foreach ($cmsPages as $cms) {
                $slug = trim((string) ($cms['slug'] ?? ''));
                $cmsTitle = trim((string) ($cms['title'] ?? ''));
                if ($slug === '' || $cmsTitle === '') {
                    continue;
                }
                $pageKey = 'cms_' . $slug;
                $existing = $this->db->table('seo_settings')->where('page_key', $pageKey)->get()->getRowArray();
                $defaultTitle = $this->buildCmsTitle($cmsTitle);
                $defaultDesc = $this->buildCmsDescription($cmsTitle, (string) ($cms['content'] ?? ''));
                $defaultKw = strtolower($cmsTitle) . ', flexthrift, designer rental, preloved fashion, india marketplace';

                if (!$existing) {
                    $this->db->table('seo_settings')->insert([
                        'page_key' => $pageKey,
                        'page_name' => 'CMS: ' . $cmsTitle,
                        'route' => '/' . ltrim($slug, '/'),
                        'title' => $defaultTitle,
                        'meta_description' => $defaultDesc,
                        'meta_keywords' => $defaultKw,
                        'og_title' => $defaultTitle,
                        'og_description' => $defaultDesc,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                    continue;
                }

                $upd = [];
                if ($this->needsTitleUpdate($existing['title'] ?? '')) {
                    $upd['title'] = $defaultTitle;
                }
                if ($this->needsDescUpdate($existing['meta_description'] ?? '')) {
                    $upd['meta_description'] = $defaultDesc;
                }
                if (trim((string) ($existing['meta_keywords'] ?? '')) === '') {
                    $upd['meta_keywords'] = $defaultKw;
                }
                if (trim((string) ($existing['og_title'] ?? '')) === '') {
                    $upd['og_title'] = $defaultTitle;
                }
                if (trim((string) ($existing['og_description'] ?? '')) === '') {
                    $upd['og_description'] = $defaultDesc;
                }
                if (!empty($upd)) {
                    $upd['updated_at'] = $now;
                    $this->db->table('seo_settings')->where('id', $existing['id'])->update($upd);
                }
            }
        }
    }

    public function down()
    {
        // Data completion migration: no destructive rollback to preserve user edits.
    }
}
// Gemini-B3_2026-12-20 END
