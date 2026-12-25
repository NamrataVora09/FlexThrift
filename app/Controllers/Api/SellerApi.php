<?php

namespace App\Controllers\Api;

use App\Controllers\Api\BaseApiController;

class SellerApi extends BaseApiController
{
    protected $format = 'json';

    public function dashboard()
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $db = \Config\Database::connect();

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();

        $stats = [
            'ttl_products' => $db->table('products')->where('seller_id', $userId)->countAllResults(),
            'pending' => $db->table('products')->where('seller_id', $userId)->where('status', 'pending')->countAllResults(),
            'approved' => $db->table('products')->where('seller_id', $userId)->where('status', 'approved')->countAllResults(),
            'rejected' => $db->table('products')->where('seller_id', $userId)->where('status', 'rejected')->countAllResults(),
        ];

        $recentProductsRaw = $db->table('products p')
            ->select('p.id, p.title, p.listing_type, p.original_price, p.price as selling_price, p.rental_cost, p.status, p.created_at,
                (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.display_order ASC LIMIT 1) as product_image,
                (SELECT COUNT(*) FROM offers o WHERE o.product_id = p.id) as offer_count')
            ->where('p.seller_id', $userId)
            ->orderBy('p.created_at', 'DESC')
            ->limit(5)
            ->get()->getResultArray();

        $totalDeals = $db->table('offers')->where('seller_id', $userId)->where('status', 'accepted')->countAllResults();

        $activeOrders = $db->table('orders')
            ->where('seller_id', $userId)
            ->whereNotIn('status', ['cancelled', 'returned', 'completed'])
            ->countAllResults();

        $activeOffers = $db->table('offers')
            ->where('seller_id', $userId)
            ->whereIn('status', ['pending', 'negotiating'])
            ->countAllResults();

        $rejectedOffersCount = $db->table('offers')
            ->where('seller_id', $userId)
            ->whereIn('status', ['rejected', 'cancelled', 'missed'])
            ->countAllResults();

        $orderRevenue = $db->table('orders')->where('seller_id', $userId)->selectSum('final_price')->get()->getRowArray()['final_price'] ?? 0;
        $offerRevenue = $db->table('offers')->where('seller_id', $userId)->where('status', 'accepted')->selectSum('offer_price')->get()->getRowArray()['offer_price'] ?? 0;

        // For 'both' users, resolve effective role based on which role is blocked
        $effectiveRole = $jwtUser['role'];
        if ($user['user_type'] === 'both') {
            if ((int) ($user['blocked_buyer'] ?? 0) === 1) {
                $effectiveRole = 'seller';
            } elseif ((int) ($user['blocked_seller'] ?? 0) === 1) {
                $effectiveRole = 'buyer';
            }
        }

        return $this->respond([
            'success' => true,
            'data' => [
                'user' => [
                    'id' => (int) $user['id'],
                    'name' => $user['name'],
                    'email' => $user['email'],
                    'user_type' => $user['user_type'],
                    'role' => $effectiveRole,
                    'reliability_score' => (int) ($user['reliability_score'] ?? 100),
                    'seller_rating_avg' => (float) ($user['seller_rating_avg'] ?? 0),
                    'seller_rating_count' => (int) ($user['seller_rating_count'] ?? 0),
                    'referral_code' => $user['referral_code'] ?? '',
                ],
                'stats' => $stats,
                'recent_products' => $recentProductsRaw,
                'total_deals' => $totalDeals,
                'total_revenue' => (float) $orderRevenue + (float) $offerRevenue,
                'active_orders' => $activeOrders,
                'active_offers' => $activeOffers,
                'offer_stats' => [
                    'accepted' => $totalDeals,
                    'rejected' => $rejectedOffersCount,
                ],
            ],
        ]);
    }

    public function myProducts()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        
        $products = $db->table('products p')
            //Namrata 16th Sep-Bug205 Start
            //->select('p.id, p.seller_id, p.title, p.product_number, p.listing_type, p.listing_type_category, p.category, p.description, p.original_price, p.price, p.rental_cost, p.rental_deposit, p.dispatch_city, p.dispatch_state, p.views_count, p.is_featured, p.admin_remarks, p.pending_reason, p.edit_request, p.created_at, p.updated_at, p.status AS status, (SELECT per.status FROM product_edit_requests per WHERE per.product_id = p.id ORDER BY per.created_at DESC LIMIT 1) AS edit_status, (SELECT per.admin_remarks FROM product_edit_requests per WHERE per.product_id = p.id ORDER BY per.created_at DESC LIMIT 1) AS edit_remarks, (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id LIMIT 1) as image, lt.usage_label')
            ->select('p.id, p.seller_id, p.title, p.product_number, p.listing_type, p.listing_type_category, p.category, p.description, p.original_price, p.price, p.rental_cost, p.rental_deposit, p.dispatch_city, p.dispatch_state, p.views_count, p.is_featured, p.admin_remarks, p.pending_reason, p.edit_request, p.created_at, p.updated_at, p.status AS status, (SELECT per.status FROM product_edit_requests per WHERE per.product_id = p.id ORDER BY per.created_at DESC LIMIT 1) AS edit_status, (SELECT per.admin_remarks FROM product_edit_requests per WHERE per.product_id = p.id ORDER BY per.created_at DESC LIMIT 1) AS edit_remarks, (SELECT per.updated_data FROM product_edit_requests per WHERE per.product_id = p.id ORDER BY per.created_at DESC LIMIT 1) AS edit_updated_data, (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id LIMIT 1) as image, lt.usage_label', false)
            //Namrata 16th Sep-Bug205 Start
            ->join('listing_types lt', 'lt.type_name = p.listing_type_category', 'left')
            ->where('p.seller_id', $jwtUser['user_id'])
            ->orderBy('p.created_at', 'DESC')
            ->get()->getResultArray();

        foreach ($products as &$p) {
            $p['image_count'] = $db->table('product_images')->where('product_id', $p['id'])->countAllResults();
            $p['offer_count'] = $db->table('offers')->where('product_id', $p['id'])->countAllResults();
            $p['views_count'] = $p['views_count'] ?? 0;
            // If edit_request = 1 and there's a pending or rejected edit request, show edit status.
            // When the product is already rejected at product level (e.g. brand block), keep that
            // status and admin_remarks as the primary message. But also expose the edit-request
            // rejection reason separately as `edit_rejection_remarks` so both can be shown to the seller.
            $p['edit_rejection_remarks'] = null; // default: no separate edit rejection message
            if ($p['edit_request'] == 1 && !empty($p['edit_status'])) {
                if ($p['status'] === 'rejected') {
                    // Product is already rejected at product level (brand block, etc.).
                    // Keep product-level status & admin_remarks, but surface the edit-request
                    // rejection reason as a secondary message so the seller sees both.
                    if ($p['edit_status'] === 'rejected' && !empty($p['edit_remarks'])) {
                        $p['edit_rejection_remarks'] = $p['edit_remarks'];
                    }
                } else {
                    // No product-level rejection — let edit-request status/remarks take over.
                    $p['status'] = $p['edit_status'];
                    if ($p['edit_status'] === 'rejected') {
                        $p['admin_remarks'] = $p['edit_remarks'] ?? 'Edit request rejected';
                    }
                }
            }
            // Normalize status: if NULL or empty (legacy data), treat as 'pending'
            if (empty($p['status'])) {
                $p['status'] = 'pending';
            }
            // Ensure admin_remarks is set even if null
            if (!isset($p['admin_remarks'])) {
                $p['admin_remarks'] = '';
            }
            //Namrata 16th sep-Bug205 Start
            // Extract edited prices from the JSON updated_data
            $p['edit_price'] = null;
            $p['edit_rental_cost'] = null;
            
            if (!empty($p['edit_updated_data'])) {
                $editedData = json_decode($p['edit_updated_data'], true);
                if (is_array($editedData)) {
                    $p['edit_price'] = $editedData['price'] ?? null;
                    $p['edit_rental_cost'] = $editedData['rental_cost'] ?? null;
                }
            }
            // Remove the raw JSON string so we don't send unnecessary heavy data to the frontend
            //Namrata 16th sep-Bug205 End
        }
        unset($p);
        return $this->respond(['success' => true, 'data' => $products]);
    }

    public function offers()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $offers = $db->table('offers o')
            ->select('o.id, o.product_id, o.buyer_id, o.seller_id, o.offer_price, o.counter_price, o.rental_start_date, o.rental_end_date, o.message, o.status, o.offer_type, o.delivery_address, o.delivery_pin_code, o.delivery_country, o.delivery_state, o.delivery_city, o.deposit_amount, o.accepted_at, o.rejected_at, o.seller_remarks, o.created_at, o.updated_at, o.offer_price as offered_price, o.seller_rated_buyer, o.buyer_rated_seller, p.title as product_title, p.product_number, p.category, p.listing_type, p.original_price, p.price as product_price, p.rental_cost as product_rental_cost, p.rental_deposit as product_rental_deposit, p.views_count as product_views, p.dispatch_city, p.dispatch_state, p.dispatch_pin_code')
            ->select('(SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) as product_image')
            ->select('(SELECT ord.status FROM orders ord WHERE ord.product_id = o.product_id AND ord.buyer_id = o.buyer_id AND ord.status != \'cancelled\' ORDER BY ord.created_at DESC LIMIT 1) as linked_order_status')
            ->select('u.name as buyer_name, u.mobile as buyer_mobile, u.email as buyer_email, u.buyer_rating_avg, u.buyer_rating_count, u.renter_reliability_score as buyer_reliability_score')
            ->select('(SELECT MAX(cv.viewed_at) FROM contact_views cv WHERE cv.user_id = o.buyer_id AND cv.product_id = o.product_id) as contact_viewed_at, \'received\' as perspective')
            ->join('products p', 'p.id = o.product_id', 'left')
            ->join('users u', 'u.id = o.buyer_id', 'left')
            ->where('o.seller_id', $jwtUser['user_id'])
            ->orderBy('o.created_at', 'DESC')
            ->get()->getResultArray();

        // Attach offer history for each offer
        // Also backfill accepted_at from updated_at for legacy rows that predate the accepted_at column
        $historyModel = new \App\Models\OfferHistoryModel();
        foreach ($offers as &$o) {
            $o['history'] = $historyModel->getHistoryByOffer($o['id']);
            if ($o['status'] === 'accepted' && empty($o['accepted_at'])) {
                $o['accepted_at'] = $o['updated_at'];
            }
        }
        unset($o);

        // Get booked dates for rental products
        $productIds = array_unique(array_column($offers, 'product_id'));
        $bookedDates = [];
        if (!empty($productIds)) {
            $bookedDates = $db->table('orders')
                ->whereIn('product_id', $productIds)
                ->where('order_type', 'rent')
                ->whereNotIn('status', ['cancelled', 'returned'])
                ->select('product_id, rental_start_date, rental_end_date')
                ->get()->getResultArray();
        }

        $acceptanceLimitDays = (float) getSystemSetting('offer_acceptance_limit_days', 7);
        $ratingPeriod = (float) getSystemSetting('seller_rating_period_days', 7);
        $rejectionWindowHours = (float) getSystemSetting('seller_rejection_window_hours', 24);
        $minRentalDays = (float) getSystemSetting('min_rental_days', 3);

        return $this->respond([
            'success' => true,
            'data' => $offers,
            'bookedDates' => $bookedDates,
            'acceptanceLimitDays' => $acceptanceLimitDays,
            'ratingPeriod' => $ratingPeriod,
            'rejectionWindowHours' => $rejectionWindowHours,
            'minRentalDays' => $minRentalDays,
        ]);
    }

    public function orders()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $orders = $db->table('orders o')
            ->select('o.*, p.title as product_title, u.name as buyer_name, (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.display_order ASC LIMIT 1) as primary_image')
            ->join('products p', 'p.id = o.product_id', 'left')
            ->join('users u', 'u.id = o.buyer_id', 'left')
            ->where('o.seller_id', $jwtUser['user_id'])
            ->orderBy('o.created_at', 'DESC')
            ->get()->getResultArray();

        return $this->respond(['success' => true, 'data' => $orders]);
    }

    public function notifications()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $notifications = $db->table('notifications')
            ->where('user_id', $jwtUser['user_id'])
            ->orderBy('created_at', 'DESC')
            ->orderBy('id', 'DESC')
            ->limit(50)
            ->get()->getResultArray();

        return $this->respond(['success' => true, 'data' => $notifications]);
    }

    public function transactions()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $transactions = $db->table('transactions')
            ->where('user_id', $jwtUser['user_id'])
            ->orderBy('created_at', 'DESC')
            ->limit(50)
            ->get()->getResultArray();

        // Synthesize free plan subscriptions
        $freeSubRows = $db->table('user_subscriptions us')
            ->select('us.*, sp.name as plan_name')
            ->join('subscription_plans sp', 'sp.id = us.plan_id', 'left')
            ->where('us.user_id', $jwtUser['user_id'])
            ->where('us.amount_paid', 0)
            ->where('us.payment_status', 'paid')
            ->where('(us.merchant_transaction_id IS NULL OR us.merchant_transaction_id = "")')
            ->get()->getResultArray();

        $user = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();

        foreach ($freeSubRows as $fs) {
            $transactions[] = [
                'id'               => 'free-' . $fs['id'],
                'order_id'         => null,
                'user_id'          => $fs['user_id'],
                'user_name'        => $user['name'] ?? '',
                'transaction_type' => 'debit',
                'amount'           => 0,
                'description'      => 'Free Plan: ' . ($fs['plan_name'] ?? 'Unknown'),
                'payment_method'   => 'free',
                'transaction_id'   => null,
                'type'             => 'subscription',
                'payment_status'   => 'paid',
                'created_at'       => $fs['created_at'],
            ];
        }

        usort($transactions, fn($a, $b) => strtotime($b['created_at']) - strtotime($a['created_at']));

        return $this->respond(['success' => true, 'data' => $transactions]);
    }

    public function uploadFormData()
    {
        $db = \Config\Database::connect();

        // Check if gender_config column exists, if not select without it
        $hasGenderConfig = $db->fieldExists('gender_config', 'listing_types');
        $selectFields = $hasGenderConfig ? 'id, type_name, category, gender_config, field_config, created_at' : 'id, type_name, category, field_config, created_at';
        $listingTypes = $db->table('listing_types')->select($selectFields)->get()->getResultArray();
        $productTypes = $db->table('product_types')->get()->getResultArray();
        $categories = $db->table('categories')->select('id, category_name as name, field_config, product_type_id, product_type_ids, applies_to')->get()->getResultArray();
        $subCategories = $db->table('sub_categories')->get()->getResultArray();
        $colors = $db->table('colors')->orderBy('name', 'ASC')->get()->getResultArray();
        $genders = $db->table('genders')->orderBy('name', 'ASC')->get()->getResultArray();
        $brands = $db->table('orignal_brands')->where('is_active', 1)->orderBy('brand_name', 'ASC')->get()->getResultArray();
        $validationRules = $db->table('validation_rules')->where('is_active', 1)->get()->getResultArray();

        // Fetch attributes with their entity assignments
        $attributes = $db->table('attributes')->get()->getResultArray();
        $attributeAssignments = $db->table('attribute_assignments')->get()->getResultArray();

        // Group attributes by entity
        $attributesByEntity = [
            'listing_type' => [],
            'category' => [],
            'sub_category' => [],
        ];

        foreach ($attributeAssignments as $assignment) {
            $entityType = $assignment['entity_type'];
            $entityId = $assignment['entity_id'];
            $attributeId = $assignment['attribute_id'];

            if (!isset($attributesByEntity[$entityType][$entityId])) {
                $attributesByEntity[$entityType][$entityId] = [];
            }

            // Find the attribute details
            $attr = null;
            foreach ($attributes as $a) {
                if ($a['id'] == $attributeId) {
                    $attr = $a;
                    break;
                }
            }

            if ($attr) {
                $attributesByEntity[$entityType][$entityId][] = [
                    'id' => $attr['id'],
                    'name' => $attr['name'],
                    'type' => $attr['type'],
                    'required' => (int) $attr['required'],
                    'allowed_values' => $attr['allowed_values'] ? json_decode($attr['allowed_values'], true) : [],
                    'placeholder' => $attr['placeholder'],
                    // Gemini-B6_2026-12-20 START
                    'min_value' => isset($attr['min_value']) && $attr['min_value'] !== null && $attr['min_value'] !== '' ? (float) $attr['min_value'] : null,
                    'max_value' => isset($attr['max_value']) && $attr['max_value'] !== null && $attr['max_value'] !== '' ? (float) $attr['max_value'] : null,
                    // Gemini-B6_2026-12-20 END
                ];
            }
        }

        $settings = $db->table('system_settings')->get()->getResultArray();
        $config = [];
        foreach ($settings as $s)
            $config[$s['setting_key']] = $s['setting_value'];

        $defaults = [
            'sale_base_discount' => 0,
            'rental_base_deposit_deduction' => 0,
            'rental_max_cost_cap_per_day' => 0,
            'fallback_rental_cost_per_day' => 0,
            'min_rental_days' => 0,
            'max_product_images' => 2,
            'max_original_price' => 1000000000, // 100 Crore (platform ceiling)
        ];
        $config = array_merge($defaults, $config);


        $pricingRules = $db->table('pricing_rules')->where('is_active', 1)->orderBy('filter_type', 'ASC')->get()->getResultArray();
        $rentalPricingRules = $db->table('rental_pricing_rules')->where('is_active', 1)->orderBy('filter_type', 'ASC')->get()->getResultArray();

        $originalBrands = $db->table('orignal_brands')->where('is_active', 1)->orderBy('brand_name', 'ASC')->get()->getResultArray();

        $sellerBrandsBuilder = $db->table('brands')->where('is_blocked', 0);
        if ($this->request->jwt_user['role'] !== 'super_admin') {
            $sellerBrandsBuilder->where('seller_id', $this->request->jwt_user['user_id']);
        }
        $sellerBrands = $sellerBrandsBuilder->orderBy('brand_name', 'ASC')->get()->getResultArray();

        // Gemini-F2_2026-11-28 START
        $locationMaster = self::getLocationMasterOptions($db);
        // return $this->respond([
        //     'success' => true,
        //     'data' => [
        //         'listing_types' => $listingTypes,
        //         'product_types' => $productTypes,
        //         'categories' => $categories,
        //         'sub_categories' => $subCategories,
        //         'colors' => $colors,
        //         'genders' => $genders,
        //         'original_brands' => $originalBrands,
        //         'validation_rules' => $validationRules,
        //         'seller_brands' => $sellerBrands,
        //         'config' => $config,
        //         'pricing_rules' => $pricingRules,
        //         'rental_pricing_rules' => $rentalPricingRules,
        //         'attributes' => $attributesByEntity,
        //     ],
        // ]);
        return $this->respond([
            'success' => true,
            'data' => [
                'listing_types' => $listingTypes,
                'product_types' => $productTypes,
                'categories' => $categories,
                'sub_categories' => $subCategories,
                'colors' => $colors,
                'genders' => $genders,
                'original_brands' => $originalBrands,
                'validation_rules' => $validationRules,
                'seller_brands' => $sellerBrands,
                'config' => $config,
                'pricing_rules' => $pricingRules,
                'rental_pricing_rules' => $rentalPricingRules,
                'attributes' => $attributesByEntity,
                'locations' => $locationMaster,
            ],
        ]);
        // Gemini-F2_2026-11-28 END
    }

    public function uploadProduct()
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $db = \Config\Database::connect();

        log_message('info', 'uploadProduct called for user_id: ' . $userId);

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        if ($user && !empty($user['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role has been blocked by the admin. You cannot upload products.'], 403);
        }

        // SuperAdmin bypasses subscription check
        if ($jwtUser['role'] !== 'super_admin') {
            log_message('info', 'Checking subscription for user_id: ' . $userId . ', role: ' . $jwtUser['role']);

            $activeSub = $db->table('user_subscriptions us')
                ->join('subscription_plans sp', 'sp.id = us.plan_id')
                ->where('us.user_id', $userId)
                ->where('us.is_active', 1)
                ->where('us.starts_at <=', date('Y-m-d H:i:s'))
                ->where('us.expires_at >=', date('Y-m-d H:i:s'))
                ->where('sp.user_type', 'seller')
                ->get()->getRowArray();

            log_message('info', 'Active subscription check result: ' . ($activeSub ? 'Found' : 'Not found'));
            if ($activeSub) {
                log_message('info', 'Active subscription details: ' . json_encode($activeSub));
            }

            if (!$activeSub) {
                // Check if there was an expired seller subscription
                $expiredSub = $db->table('user_subscriptions us')
                    ->join('subscription_plans sp', 'sp.id = us.plan_id')
                    ->where('us.user_id', $userId)
                    ->where('us.is_active', 1)
                    ->where('us.expires_at <', date('Y-m-d H:i:s'))
                    ->where('sp.user_type', 'seller')
                    ->get()->getRowArray();
                if ($expiredSub) {
                    log_message('info', 'Found expired subscription: ' . json_encode($expiredSub));
                    return $this->respond(['success' => false, 'message' => 'Your subscription has expired on ' . date('d M Y', strtotime($expiredSub['expires_at'])) . '. Please renew your plan to upload products.'], 403);
                }
                log_message('error', 'No active seller subscription found for user_id: ' . $userId);
                return $this->respond(['success' => false, 'message' => 'No active seller subscription found. Please subscribe to a seller plan to upload products.'], 403);
            }

            // Check subscription limit for quantity-based plans
            if ($activeSub['plan_type'] === 'quantity') {
                $limitValue = (int) $activeSub['limit_value'];
                $usageCount = (int) $activeSub['usage_count'];

                log_message('info', 'Quantity-based plan check - Limit: ' . $limitValue . ', Usage: ' . $usageCount);

                if ($limitValue <= 0) {
                    log_message('error', 'Subscription limit is 0 for user_id: ' . $userId);
                    return $this->respond(['success' => false, 'message' => 'Your subscription plan has 0 product uploads. Please upgrade your plan to upload products.'], 403);
                }

                if ($usageCount >= $limitValue) {
                    log_message('error', 'Subscription limit reached for user_id: ' . $userId . ', Usage: ' . $usageCount . ', Limit: ' . $limitValue);
                    return $this->respond(['success' => false, 'message' => 'You have reached your product upload limit (' . $limitValue . ' uploads). Please upgrade your plan to upload more products.'], 403);
                }
            }
        }

        $data = $this->request->getPost();

        // Map frontend field names to backend expected names for validation
        $fieldMap = [
            'used_times' => 'times_used',
            'description' => 'condition_description',
        ];

        // Gemini-F2_2026-11-28 START
        // $mappedData = [];
        // foreach ($data as $key => $value) {
        //     $mappedKey = $fieldMap[$key] ?? $key;
        //     $mappedData[$mappedKey] = $value;
        // }
        $mappedData = [];
        foreach ($data as $key => $value) {
            $mappedKey = $fieldMap[$key] ?? $key;
            if (in_array($mappedKey, ['dispatch_state', 'dispatch_city'], true) && is_string($value)) {
                $value = self::normalizeLocationText($value);
            }
            // Gemini-F4_2026-11-28 START
            if (in_array($mappedKey, ['inclusions', 'exclusions', 'defects_declarations'], true) && is_string($value)) {
                $value = trim($value);
            }
            // Gemini-F4_2026-11-28 END
            $mappedData[$mappedKey] = $value;
        }
        // Gemini-F2_2026-11-28 END

        $rules = [
            'title' => 'required|min_length[3]|max_length[200]',
            'listing_type' => 'required|in_list[sell,rent]',
            'listing_type_category' => 'required',
            'product_type' => 'required',
            'category_id' => 'required',
            'original_price' => 'required|numeric|greater_than[0]',
            'times_used' => 'required|integer|greater_than_equal_to[0]',
            'condition_description' => 'required',
            // Gemini-F4_2026-11-28
            'defects_declarations' => 'required',
            'color' => 'required',
            'dispatch_address' => 'required|min_length[5]',
            'dispatch_state' => 'required|min_length[2]',
            'dispatch_city' => 'required|min_length[2]',
            'dispatch_pin_code' => 'required|regex_match[/^[0-9]{6}$/]',
        ];

        // Gemini-F4_2026-11-28 START
        // if (!$this->validate($rules, $mappedData)) {
        //     return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => $this->validator->getErrors()], 422);
        // }
        if (!$this->validate($rules, $mappedData)) {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => $this->validator->getErrors()], 422);
        }
        if (trim((string) ($mappedData['defects_declarations'] ?? '')) === '') {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['defects_declarations' => 'Any Defects / Declarations is required']], 422);
        }
        // Gemini-F4_2026-11-28 END

        // Gemini-F2_2026-11-28 START
        $locationErrors = self::validateLocationFields($mappedData, true);
        if (!empty($locationErrors)) {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => $locationErrors], 422);
        }
        [$resolvedState, $resolvedCity] = self::syncAllowedLocation(
            $db,
            $mappedData['dispatch_state'] ?? '',
            $mappedData['dispatch_city'] ?? '',
            false
        );
        // Gemini-F2_2026-11-28 END

        // Validate product images
        $allFiles = $this->request->getFiles();
        $imageFiles = $allFiles['product_images'] ?? $allFiles['images'] ?? null;
        if (!$imageFiles || (is_array($imageFiles) && count($imageFiles) === 0)) {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['product_images' => 'At least one product image is required']], 422);
        }

        // Debug: Log received files
        log_message('info', 'Received files: ' . json_encode(array_keys($allFiles)));
        if (isset($allFiles['images'])) {
            log_message('info', 'Images count: ' . count($allFiles['images']));
        }
        if (isset($allFiles['bill_images'])) {
            log_message('info', 'Bill images count: ' . count($allFiles['bill_images']));
        }

        // Resolve category name from category_id
        $categoryName = '';
        if (!empty($data['category_id'])) {
            $cat = $db->table('categories')->where('id', $data['category_id'])->get()->getRowArray();
            if ($cat)
                $categoryName = $cat['category_name'];
        }

        // Resolve sub-category name from sub_category_id
        $subCategoryName = '';
        if (!empty($data['sub_category_id'])) {
            $subCat = $db->table('sub_categories')->where('id', $data['sub_category_id'])->get()->getRowArray();
            if ($subCat)
                $subCategoryName = $subCat['name'];
        }

        // Resolve listing type category name
        $listingTypeCatName = '';
        if (!empty($data['listing_type_category'])) {
            $lt = $db->table('listing_types')->where('id', $data['listing_type_category'])->get()->getRowArray();
            if ($lt)
                $listingTypeCatName = $lt['type_name'];
        }

        // Resolve product type name
        $productTypeName = '';
        if (!empty($data['product_type'])) {
            $pt = $db->table('product_types')->where('id', $data['product_type'])->get()->getRowArray();
            if ($pt)
                $productTypeName = $pt['name'];
        }

        // Pricing Validation using dynamic rules
        $v = $this->validatePricing($data);
        if (!$v['success'])
            return $this->respond($v, 422);

        // Gemini-B6_2026-12-20 START
        // OLD CODE — retained for reference
        // // Validate required attributes based on category/sub-category
        // $specifications = $data['specifications'] ?? null;
        // $specArray = is_string($specifications) ? json_decode($specifications, true) : $specifications;
        //
        // // Fetch required attributes for this product's category/sub-category
        // $requiredAttributes = $this->getRequiredAttributes($db, $categoryName, $subCategoryName, $listingTypeCatName);
        //
        // if (!empty($requiredAttributes)) {
        //     if (!is_array($specArray) || empty($specArray)) {
        //         return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['specifications' => 'Required attributes are missing: ' . implode(', ', $requiredAttributes)]], 422);
        //     }
        //
        //     $missingAttributes = [];
        //     foreach ($requiredAttributes as $attrName) {
        //         if (!isset($specArray[$attrName]) || trim($specArray[$attrName]) === '') {
        //             $missingAttributes[] = $attrName;
        //         }
        //     }
        //
        //     if (!empty($missingAttributes)) {
        //         return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['specifications' => 'Required attributes are missing: ' . implode(', ', $missingAttributes)]], 422);
        //     }
        // }
        $specifications = $data['specifications'] ?? null;
        $specArray = is_string($specifications) ? json_decode($specifications, true) : $specifications;
        $specError = $this->validateProductSpecifications($db, $specArray, $categoryName, $subCategoryName, $listingTypeCatName);
        if ($specError !== null) {
            return $this->respond($specError, 422);
        }
        // Gemini-B6_2026-12-20 END

        // Validate brand listing type compatibility
        if (!empty($data['orignal_brand_id'])) {
            if (!$this->validateBrandListingType($db, 'orignal_brands', $data['orignal_brand_id'], $data['listing_type_category'] ?? null)) {
                return $this->respond([
                    'success' => false, 
                    'message' => 'The selected original brand is not available for this listing type. Please select a different brand or change the listing type.'
                ], 422);
            }
        }

        if (!empty($data['brand_id'])) {
            if (!$this->validateBrandListingType($db, 'brands', $data['brand_id'], $data['listing_type_category'] ?? null)) {
                return $this->respond([
                    'success' => false, 
                    'message' => 'The selected brand is not available for this listing type. Please select a different brand or change the listing type.'
                ], 422);
            }
        }

        // Check if admin review is required
        $reviewSetting = $db->table('system_settings')->where('setting_key', 'product_approval_required')->get()->getRowArray();
        $reviewRequired = ($reviewSetting && ($reviewSetting['setting_value'] == '1' || $reviewSetting['setting_value'] == 'true'));

        $role = $jwtUser['role'];
        $isSuperAdmin = in_array($role, ['super_admin', 'superadmin']);
        $isAdmin = ($role === 'admin');

        if ($isSuperAdmin) {
            $isAutoApproved = true;
        } elseif ($isAdmin) {
            $isAutoApproved = !$reviewRequired;
        } else {
            // Sellers always require approval
            $isAutoApproved = false;
        }

        // Gemini-F7_2026-12-25 START
        $autoDisplayTier = null;
        if ($jwtUser['role'] !== 'super_admin') {
            $nowSubCheck = date('Y-m-d H:i:s');
            $activePremiumSub = $db->table('user_subscriptions us')
                ->select('sp.id, sp.name, sp.is_featured')
                ->join('subscription_plans sp', 'sp.id = us.plan_id')
                ->where('us.user_id', $userId)
                ->where('us.is_active', 1)
                ->where('us.starts_at <=', $nowSubCheck)
                ->where('us.expires_at >=', $nowSubCheck)
                ->where('sp.user_type', 'seller')
                ->groupStart()
                    ->where('sp.is_featured', 1)
                    ->orWhere('LOWER(sp.name) LIKE', '%premium%')
                ->groupEnd()
                ->get()->getRowArray();
            if ($activePremiumSub) {
                $autoDisplayTier = 'premium';
            }
        }
        // Gemini-F7_2026-12-25 END

        $productData = [
            'seller_id' => $userId,
            'title' => $data['title'],
            'description' => $data['condition_description'],
            // Gemini-F4_2026-11-28 START
            'inclusions' => ($inc = trim((string)($data['inclusions'] ?? ''))) !== '' ? $inc : null,
            'exclusions' => ($exc = trim((string)($data['exclusions'] ?? ''))) !== '' ? $exc : null,
            'defects_declarations' => trim((string)($data['defects_declarations'] ?? '')),
            // Gemini-F4_2026-11-28 END
            'listing_type' => $data['listing_type'],
            'listing_type_category' => $listingTypeCatName,
            'product_type' => $productTypeName,
            'category' => $categoryName,
            'sub_category' => $subCategoryName,
            'gender' => $data['gender'] ?? null,
            'original_price' => $data['original_price'],
            'price' => $data['price'] ?? 0,
            'rental_deposit' => $data['rental_deposit'] ?? null,
            'rental_cost' => $data['rental_cost'] ?? null,
            'used_times' => $data['times_used'],
            'usage_label' => $data['usage_label'] ?? 'Times Used',
            'brand_id' => $data['brand_id'] ?? null,
            'orignal_brand_id' => $data['orignal_brand_id'] ?? null,
            'color' => $data['color'] ?? null,
            'size' => $data['size'] ?? null,
            'allow_alter_fitting' => !empty($data['allow_alter_fitting']) ? 1 : 0,
            'has_bill' => 0, // Will be updated if bill images are uploaded
            'dispatch_address' => $data['dispatch_address'] ?? null,
            'dispatch_pin_code' => $data['dispatch_pin_code'] ?? null,
            // Gemini-F2_2026-11-28 START
            // 'dispatch_state' => $data['dispatch_state'] ?? null,
            // 'dispatch_city' => $data['dispatch_city'] ?? null,
            'dispatch_state' => $resolvedState,
            'dispatch_city' => $resolvedCity,
            // Gemini-F2_2026-11-28 END
            'specifications' => $data['specifications'] ?? null,
            // Gemini-F7_2026-12-25
            'display_tier' => $autoDisplayTier,
            'status' => $isAutoApproved ? 'approved' : 'pending',
            'created_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s'),
        ];

        $db->table('products')->insert($productData);
        $productId = $db->insertID();

        if (!$productId) {
            return $this->respond(['success' => false, 'message' => 'Failed to create product'], 500);
        }

        // Gemini-F2_2026-11-28 START
        // Only auto-add custom "Others" location to allowed_locations if auto-approved;
        // pending products are synced when Admin/SuperAdmin approves them.
        if ($isAutoApproved) {
            self::syncAllowedLocation($db, $resolvedState, $resolvedCity, true);
        }
        // Gemini-F2_2026-11-28 END

        // Deduct from quantity-based seller subscription (only on product creation, not editing)
        if ($jwtUser['role'] !== 'super_admin') {
            $activeSub = $db->table('user_subscriptions us')
                ->select('us.*, sp.plan_type, sp.limit_value')
                ->join('subscription_plans sp', 'sp.id = us.plan_id')
                ->where('us.user_id', $userId)
                ->where('us.is_active', 1)
                ->where('us.starts_at <=', date('Y-m-d H:i:s'))
                ->where('us.expires_at >=', date('Y-m-d H:i:s'))
                ->where('sp.user_type', 'seller')
                ->where('sp.plan_type', 'quantity')
                ->get()->getRowArray();

            if ($activeSub) {
                $newCount = (int) $activeSub['usage_count'] + 1;
                $update = ['usage_count' => $newCount];
                // Auto-deactivate when all product uploads are exhausted
                if ($newCount >= (int) $activeSub['limit_value']) {
                    $update['is_active'] = 0;
                }
                $db->table('user_subscriptions')->where('id', $activeSub['id'])->update($update);

                if (isset($update['is_active']) && $update['is_active'] === 0) {
                    $this->recalibrateUserSubscriptions($userId, 'seller');
                }
            }
        }

        // Handle image uploads
        $allFiles = $this->request->getFiles();
        // Support both 'product_images' (mobile payload key) and legacy 'images' key
        $imageFiles = $allFiles['product_images'] ?? $allFiles['images'] ?? null;

        // Get image settings
        $maxImages = (int) getSystemSetting('max_product_images', 2);
        $maxImageSizeMB = (float) getSystemSetting('max_image_size_mb', 2);
        $maxImageSizeBytes = $maxImageSizeMB * 1024 * 1024;

        if ($imageFiles) {
            // Validate image count
            $imageCount = is_array($imageFiles) ? count($imageFiles) : 1;
            if ($imageCount > $maxImages) {
                return $this->respond(['success' => false, 'message' => "Maximum {$maxImages} images allowed per product. You uploaded {$imageCount} images."], 422);
            }

            log_message('info', 'Processing product_images array');
            $uploadPath = FCPATH . 'uploads/products/';
            if (!is_dir($uploadPath))
                mkdir($uploadPath, 0777, true);

            $order = 0;
            foreach ($imageFiles as $img) {
                log_message('info', 'Processing image: ' . ($img ? 'valid file' : 'null'));
                if ($img && $img->isValid() && !$img->hasMoved()) {
                    // Validate image size
                    $imageSize = $img->getSize();
                    if ($imageSize > $maxImageSizeBytes) {
                        $imageSizeMB = round($imageSize / (1024 * 1024), 2);
                        return $this->respond(['success' => false, 'message' => "Image size exceeds maximum limit of {$maxImageSizeMB}MB. Your image is {$imageSizeMB}MB."], 422);
                    }

                    $newName = $img->getRandomName();
                    $img->move($uploadPath, $newName);
                    $db->table('product_images')->insert([
                        'product_id' => $productId,
                        'image_path' => 'uploads/products/' . $newName,
                        'display_order' => $order++,
                    ]);
                    log_message('info', 'Image saved: ' . $newName);
                } else {
                    log_message('info', 'Image not valid or already moved: ' . ($img ? $img->getErrorString() : 'null'));
                }
            }
        } else {
            log_message('info', 'No product_images array found');
        }

        // Handle bill files (save into public uploads for web access) - allow up to 2 files (images or PDFs)
        $billPaths = [];
        if (isset($allFiles['bill_images'])) {
            log_message('info', 'Processing bill_images array');
            $uploadPath = FCPATH . 'uploads/bills/';
            if (!is_dir($uploadPath)) {
                mkdir($uploadPath, 0777, true);
            }

            $count = 0;
            foreach ($allFiles['bill_images'] as $file) {
                log_message('info', 'Processing bill file: ' . ($file ? 'valid file' : 'null'));
                if ($file && $file->isValid() && !$file->hasMoved() && $count < 2) {
                    $newName = $file->getRandomName();
                    try {
                        $file->move($uploadPath, $newName);
                        $billPaths[] = 'uploads/bills/' . $newName;
                        log_message('info', 'Bill file saved: ' . $newName);
                    } catch (\Exception $e) {
                        log_message('error', 'API uploadProduct: failed to move bill file for product ' . $productId . ' - ' . $e->getMessage());
                    }
                    $count++;
                } elseif ($file && $file->getError() !== UPLOAD_ERR_NO_FILE) {
                    log_message('info', 'Bill file not valid: ' . $file->getErrorString());
                }
            }

            if (!empty($billPaths)) {
                // If single file, keep string for backwards compatibility; if multiple, save JSON array
                $billField = count($billPaths) === 1 ? $billPaths[0] : json_encode($billPaths);
                try {
                    $db->table('products')->where('id', $productId)->update([
                        'bill_image' => $billField,
                        'has_bill' => 1
                    ]);
                    log_message('info', 'Updated product with bill images');
                } catch (\Exception $e) {
                    log_message('error', 'API uploadProduct: failed to update bill_image for product ' . $productId . ' - ' . $e->getMessage());
                }
            }
        } else {
            log_message('info', 'No bill_images array found');
        }

        return $this->respond([
            'success' => true,
            'message' => $isAutoApproved ? 'Product uploaded successfully!' : 'Product uploaded successfully. Pending admin approval.',
            'data' => ['product_id' => $productId],
        ], 201);
    }

    /**
     * POST /api/v1/seller/accept-offer/{id}
     */
    public function acceptOffer(int $id)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        // Check if seller is blocked
        $currentUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
        if ($currentUser && !empty($currentUser['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role has been restricted by the administrator.'], 403);
        }

        $data = $this->request->getJSON(true) ?? [];

        $isAdmin = in_array($jwtUser['role'], ['admin', 'super_admin']);
        $query = $db->table('offers')->where('id', $id);
        if (!$isAdmin) {
            $query->where('seller_id', $jwtUser['user_id']);
        }
        $offer = $query->get()->getRowArray();

        if (!$offer)
            return $this->respond(['success' => false, 'message' => 'Offer not found or permission denied'], 404);
        $product = $db->table('products')->where('id', $offer['product_id'])->get()->getRowArray();
        $offerType = $offer['offer_type'] ?? $product['listing_type'];

        // Expired check
        $acceptanceLimitDays = (float) getSystemSetting('offer_acceptance_limit_days', 7);
        $createdTs = strtotime($offer['created_at']);
        if (time() > $createdTs + ($acceptanceLimitDays * 86400)) {
            return $this->respond(['success' => false, 'message' => 'This offer has expired.'], 400);
        }

        // Prevent acceptance if the product is already sold (for sale) or booked (for rent) during overlapping dates
        $overlapQuery = $db->table('offers')
            ->where('product_id', $offer['product_id'])
            ->where('id !=', $id)
            ->where('status', 'accepted');

        if ($offerType === 'rent') {
            $overlapQuery->groupStart()
                ->where('rental_start_date <=', $offer['rental_end_date'])
                ->where('rental_end_date >=', $offer['rental_start_date'])
                ->groupEnd();
        }

        if ($overlapQuery->countAllResults() > 0) {
            $msg = ($offerType === 'rent')
                ? 'These dates conflict with an existing accepted booking.'
                : 'This product has already been sold to another buyer.';
            return $this->respond(['success' => false, 'message' => $msg], 409);
        }

        $db->table('offers')->where('id', $id)->update([
            'status' => 'accepted',
            'seller_remarks' => $data['remarks'] ?? '',
            'accepted_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        // Create order
        $product = $db->table('products')->where('id', $offer['product_id'])->get()->getRowArray();
        $db->table('orders')->insert([
            'order_number' => 'FLX' . strtoupper(uniqid()),
            'product_id' => $offer['product_id'],
            'buyer_id' => $offer['buyer_id'],
            'seller_id' => $offer['seller_id'],
            'order_type' => $offer['offer_type'] ?? 'sale',
            'final_price' => $offer['offer_price'],
            'deposit_amount' => $offer['deposit_amount'] ?? null,
            'rental_start_date' => $offer['rental_start_date'] ?? null,
            'rental_end_date' => $offer['rental_end_date'] ?? null,
            'delivery_address' => $offer['delivery_address'] ?? null,
            'delivery_pin_code' => $offer['delivery_pin_code'] ?? null,
            'payment_status' => 'pending',
            'status' => 'pending',
            'created_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        $orderId = $db->insertID();

        if (!$orderId) {
            return $this->respond(['success' => false, 'message' => 'Failed to create order'], 500);
        }

        $db->table('order_status_history')->insert([
            'order_id' => $orderId,
            'status' => 'pending',
            'updated_by' => $jwtUser['user_id'],
            'remarks' => 'Order created from accepted offer',
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        // Notify the accepted buyer
        $db->table('notifications')->insert([
            'user_id' => $offer['buyer_id'],
            'title' => 'Offer Accepted!',
            'message' => 'Your offer of ₹' . $offer['offer_price'] . ' on "' . ($product['title'] ?? '') . '" has been accepted.',
            'type' => 'offer',
            'related_id' => $id,
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        // Mark product as sold only for sell-type offers; rental products stay approved so they remain listed
        if (($offer['offer_type'] ?? $product['listing_type']) !== 'rent') {
            $db->table('products')->where('id', $offer['product_id'])->update(['status' => 'sold', 'updated_at' => date('Y-m-d H:i:s')]);
        }

        // Auto-reject competing offers
        // For 'sell' products, reject ALL others. For 'rent' products, reject only those that overlap in dates.
        $offerType = $offer['offer_type'] ?? $product['listing_type'];
        $otherOffersQuery = $db->table('offers')
            ->where('product_id', $offer['product_id'])
            ->where('id !=', $id)
            ->whereIn('status', ['pending', 'negotiating']);

        if ($offerType === 'rent') {
            $otherOffersQuery->groupStart()
                ->where('rental_start_date <=', $offer['rental_end_date'])
                ->where('rental_end_date >=', $offer['rental_start_date'])
                ->groupEnd();
        }

        $otherOffers = $otherOffersQuery->get()->getResultArray();

        $autoRejectRemark = ($offerType === 'rent')
            ? 'Another buyer\'s offer for these dates has been accepted.'
            : 'Another buyer\'s offer for this product has been accepted.';
        $autoRejectNotif = ($offerType === 'rent')
            ? 'Sorry, another buyer\'s offer on "' . ($product['title'] ?? '') . '" for overlapping dates was accepted. Your offer has been closed.'
            : 'Sorry, another buyer\'s offer on "' . ($product['title'] ?? '') . '" was accepted. Your offer has been closed.';

        foreach ($otherOffers as $other) {
            $db->table('offers')->where('id', $other['id'])->update([
                'status' => 'rejected',
                'seller_remarks' => $autoRejectRemark,
                'updated_at' => date('Y-m-d H:i:s'),
                'rejected_at' => date('Y-m-d H:i:s'),//Namrata 13th Sep-Bug207
            ]);
            $db->table('notifications')->insert([
                'user_id' => $other['buyer_id'],
                'title' => 'Offer Not Accepted',
                'message' => $autoRejectNotif,
                'type' => 'offer',
                'related_id' => $other['id'],
                'is_read' => 0,
                'created_at' => date('Y-m-d H:i:s'),
            ]);
        }

        return $this->respond(['success' => true, 'message' => 'Offer accepted, order created', 'data' => ['order_id' => $orderId]]);
    }

    /**
     * POST /api/v1/seller/suggest-dates/{id}
     * Seller suggests alternate rental dates instead of outright accepting.
     * Sets offer to 'negotiating' so the buyer can review and accept/decline.
     */
    public function suggestDates(int $id)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        // Check if seller is blocked
        $currentUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
        if ($currentUser && !empty($currentUser['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role has been restricted by the administrator.'], 403);
        }

        $data = $this->request->getJSON(true) ?? [];

        $isAdmin = in_array($jwtUser['role'], ['admin', 'super_admin']);
        $query = $db->table('offers')->where('id', $id);
        if (!$isAdmin) {
            $query->where('seller_id', $jwtUser['user_id']);
        }
        $offer = $query->get()->getRowArray();

        if (!$offer)
            return $this->respond(['success' => false, 'message' => 'Offer not found or permission denied'], 404);
        // Allow date suggestions on pending and negotiating offers
        if (!in_array($offer['status'], ['pending', 'negotiating']))
            return $this->respond(['success' => false, 'message' => 'Date suggestions are only allowed on pending or negotiating offers'], 400);

        $newStart = $data['rental_start_date'] ?? null;
        $newEnd = $data['rental_end_date'] ?? null;
        $remarks = $data['remarks'] ?? '';

        if (!$newStart || !$newEnd) {
            return $this->respond(['success' => false, 'message' => 'Both start and end dates are required'], 400);
        }

        // Enforce minimum rental days from system settings
        helper('price_calculator');
        $minDays = (float) getSystemSetting('min_rental_days', 3);
        $days = (int) ceil((strtotime($newEnd) - strtotime($newStart)) / 86400) + 1; // inclusive
        if ($days < $minDays) {
            return $this->respond(['success' => false, 'message_key' => 'rental_min_days_error', 'message_params' => ['min' => $minDays, 'selected' => $days]], 400);
        }

        // Check for conflicts with already accepted offers
        $overlapping = $db->table('offers')
            ->where('product_id', $offer['product_id'])
            ->where('id !=', $id)
            ->where('status', 'accepted')
            ->where('rental_start_date <=', $newEnd)
            ->where('rental_end_date >=', $newStart)
            ->countAllResults();

        if ($overlapping > 0) {
            return $this->respond(['success' => false, 'message' => 'The suggested dates conflict with an existing booking'], 409);
        }

        // Recalculate price based on suggested nights × rental cost
        $product = $db->table('products')->where('id', $offer['product_id'])->get()->getRowArray();
        $rentalCost = (float) ($product['rental_cost'] ?? $product['price'] ?? 0);
        $days = max(1, (int) ceil((strtotime($newEnd) - strtotime($newStart)) / 86400) + 1); // inclusive
        $newPrice = $rentalCost * $days;

        $msg = 'Seller suggests new dates: ' . date('d M Y', strtotime($newStart)) . ' to ' . date('d M Y', strtotime($newEnd)) . ($remarks ? '. Note: ' . $remarks : '');

        $db->table('offers')->where('id', $id)->update([
            'status' => 'negotiating',
            'rental_start_date' => $newStart,
            'rental_end_date' => $newEnd,
            'offer_price' => $newPrice,
            'seller_remarks' => $remarks,
            'message' => $msg,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        log_message('error', "Offer {$id} updated to negotiating status. New dates: {$newStart} to {$newEnd}");

        // Record in history
        $db->table('offer_history')->insert([
            'offer_id' => $id,
            'changed_by' => $jwtUser['user_id'],
            'action' => 'seller_suggest_dates',
            'old_start_date' => $offer['rental_start_date'],
            'old_end_date' => $offer['rental_end_date'],
            'new_start_date' => $newStart,
            'new_end_date' => $newEnd,
            'new_price' => $newPrice,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        // Notify buyer
        $db->table('notifications')->insert([
            'user_id' => $offer['buyer_id'],
            'title' => 'Seller Suggested New Dates',
            'message' => 'The seller has suggested new rental dates for "' . ($product['title'] ?? '') . '": ' . date('d M Y', strtotime($newStart)) . ' to ' . date('d M Y', strtotime($newEnd)) . ' (Price: ₹' . number_format($newPrice, 2) . '). Please review and accept or decline.',
            'type' => 'offer',
            'related_id' => $id,
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respond(['success' => true, 'message' => 'Date suggestion sent to buyer']);
    }

    /**
     * POST /api/v1/seller/reject-offer/{id}
     */
    public function rejectOffer(int $id)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $user = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
        if ($jwtUser['role'] !== 'super_admin' && (int) ($user['blocked_seller'] ?? 0) === 1) {
            return $this->respond(['success' => false, 'message' => 'Your seller role is currently blocked. Access restricted.'], 403);
        }

        $data = $this->request->getJSON(true) ?? [];

        $isAdmin = in_array($jwtUser['role'], ['admin', 'super_admin']);
        $query = $db->table('offers')->where('id', $id);
        if (!$isAdmin) {
            $query->where('seller_id', $jwtUser['user_id']);
        }
        $offer = $query->get()->getRowArray();

        if (!$offer)
            return $this->respond(['success' => false, 'message' => 'Offer not found or permission denied'], 404);

        if ($offer['status'] === 'accepted') {
            // Seller retraction: only allowed within the rejection window
            $rejectionWindowHours = (float) getSystemSetting('seller_rejection_window_hours', 24);
            // Fall back to updated_at for legacy offers accepted before accepted_at column was populated
            $acceptedAt = !empty($offer['accepted_at']) ? $offer['accepted_at'] : ($offer['updated_at'] ?? null);
            if (!$acceptedAt) {
                return $this->respond(['success' => false, 'message' => 'Rejection window unavailable for this offer'], 400);
            }
            $windowExpiry = strtotime($acceptedAt) + ($rejectionWindowHours * 3600);
            if (time() > $windowExpiry) {
                return $this->respond(['success' => false, 'message' => 'Rejection window has expired. You can no longer retract this accepted offer.'], 400);
            }

            // Cancel the linked order (if any) that is still in pending/unpaid state
            $order = $db->table('orders')
                ->where('product_id', $offer['product_id'])
                ->where('buyer_id', $offer['buyer_id'])
                ->where('seller_id', $offer['seller_id'])
                ->where('status', 'pending')
                ->where('payment_status', 'pending')
                ->get()->getRowArray();
            if ($order) {
                $db->table('orders')->where('id', $order['id'])->update([
                    'status' => 'cancelled',
                    'updated_at' => date('Y-m-d H:i:s'),
                ]);
                $db->table('order_status_history')->insert([
                    'order_id' => $order['id'],
                    'status' => 'cancelled',
                    'updated_by' => $jwtUser['user_id'],
                    'remarks' => 'Order cancelled: seller retracted acceptance within rejection window.',
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
            }

            // Restore product to approved status
            $db->table('products')->where('id', $offer['product_id'])->update([
                'status' => 'approved',
                'updated_at' => date('Y-m-d H:i:s'),
            ]);

            // Revert only offers that were rejected BECAUSE of the accepted offer:
            // - rejected_at must be >= when the accepted offer was accepted (i.e. rejected as a side-effect)
            // - AND their date range must overlap with the retracted offer's dates (for rental offers)
            $product = $db->table('products')->where('id', $offer['product_id'])->get()->getRowArray();
            $acceptedOfferStart = $offer['rental_start_date'] ?? null;
            $acceptedOfferEnd   = $offer['rental_end_date']   ?? null;
            $acceptedAt         = !empty($offer['accepted_at']) ? $offer['accepted_at'] : ($offer['updated_at'] ?? null);

            $revertQuery = $db->table('offers')
                ->where('product_id', $offer['product_id'])
                ->where('id !=', $id)
                ->where('status', 'rejected');

            // Only revert offers that were rejected at or after the acceptance moment
            // (pre-existing rejections from before the acceptance must not be touched)
            if ($acceptedAt) {
                $revertQuery->where('rejected_at >=', $acceptedAt);
            }

            // For rental offers: only revert if dates overlap with the retracted offer
            // Non-rental (sale/buy) offers have no date fields — treat them as always overlapping
            if ($acceptedOfferStart && $acceptedOfferEnd) {
                // Overlap condition: offer.start <= retracted.end AND offer.end >= retracted.start
                $revertQuery->groupStart()
                    ->where('rental_start_date IS NULL')
                    ->orGroupStart()
                        ->where('rental_start_date <=', $acceptedOfferEnd)
                        ->where('rental_end_date >=', $acceptedOfferStart)
                    ->groupEnd()
                ->groupEnd();
            }

            $revertedOffers = $revertQuery->get()->getResultArray();

            if (!empty($revertedOffers)) {
                $revertIds = array_column($revertedOffers, 'id');
                $db->table('offers')
                    ->whereIn('id', $revertIds)
                    ->update([
                        'status'         => 'pending',
                        'seller_remarks' => '',
                        'updated_at'     => date('Y-m-d H:i:s'),
                        'rejected_at' => date('Y-m-d H:i:s'),//Namrata 13th Sep-Bug207
                    ]);

                // Notify each reverted buyer that their offer is active again
                foreach ($revertedOffers as $rv) {
                    $db->table('notifications')->insert([
                        'user_id'    => $rv['buyer_id'],
                        'title'      => 'Offer Reopened',
                        'message'    => 'Good news! The seller has retracted their acceptance on "' . ($product['title'] ?? '') . '". Your offer is now active again.',
                        'type'       => 'offer',
                        'related_id' => $rv['id'],
                        'is_read'    => 0,
                        'created_at' => date('Y-m-d H:i:s'),
                    ]);
                }
            }

            $db->table('offers')->where('id', $id)->update([
                'status' => 'rejected',
                'seller_remarks' => $data['remarks'] ?? '',
                'rejected_at' => date('Y-m-d H:i:s'),
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
            $db->table('notifications')->insert([
                'user_id' => $offer['buyer_id'],
                'title' => 'Offer Retracted',
                'message' => 'The seller has retracted their acceptance of your offer on "' . ($product['title'] ?? '') . '".' . ($data['remarks'] ? ' Reason: ' . $data['remarks'] : ''),
                'type' => 'offer',
                'related_id' => $id,
                'is_read' => 0,
                'created_at' => date('Y-m-d H:i:s'),
            ]);

            return $this->respond(['success' => true, 'message' => 'Acceptance retracted. Offer has been rejected.']);
        }

        if ($offer['status'] !== 'pending') {
            return $this->respond(['success' => false, 'message' => 'Only pending or accepted (within window) offers can be rejected'], 400);
        }

        $db->table('offers')->where('id', $id)->update([
            'status' => 'rejected',
            'seller_remarks' => $data['remarks'] ?? '',
            'rejected_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s')
        ]);

        // Notify buyer
        $product = $db->table('products')->where('id', $offer['product_id'])->get()->getRowArray();
        $db->table('notifications')->insert([
            'user_id' => $offer['buyer_id'],
            'title' => 'Offer Rejected',
            'message' => 'Your offer on "' . ($product['title'] ?? '') . '" was rejected.' . ($data['remarks'] ? ' Reason: ' . $data['remarks'] : ''),
            'type' => 'offer',
            'related_id' => $id,
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respond(['success' => true, 'message' => 'Offer rejected']);
    }

    /**
     * GET /api/v1/seller/chats
     * Returns all offers that have at least one message, with last message + unread count
     */
    public function chats()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $conversations = $db->query("
            SELECT
                o.id            AS offer_id,
                o.status        AS offer_status,
                o.offer_price,

                p.title         AS product_title,
                p.id            AS product_id,
                u.name          AS buyer_name,
                u.id            AS buyer_id,
                lm.message      AS last_message,
                lm.sender_role  AS last_sender_role,
                lm.created_at   AS last_message_at,
                (SELECT COUNT(*) FROM offer_messages
                    WHERE offer_id = o.id AND sender_role = 'buyer' AND is_read = 0) AS unread_count
            FROM offers o
            JOIN products p ON p.id = o.product_id
            JOIN users u ON u.id = o.buyer_id
            JOIN (
                SELECT offer_id, message, sender_role, created_at
                FROM offer_messages om1
                WHERE created_at = (
                    SELECT MAX(created_at) FROM offer_messages om2 WHERE om2.offer_id = om1.offer_id
                )
            ) lm ON lm.offer_id = o.id
            WHERE o.seller_id = ?
            ORDER BY lm.created_at DESC
        ", [$jwtUser['user_id']])->getResultArray();

        return $this->respond(['success' => true, 'data' => $conversations]);
    }

    /**
     * GET /api/v1/seller/offer-messages/{offerId}
     */
    public function getOfferMessages(int $offerId)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $offer = $db->table('offers')->where('id', $offerId)->where('seller_id', $jwtUser['user_id'])->get()->getRowArray();
        if (!$offer)
            return $this->respond(['success' => false, 'message' => 'Offer not found'], 404);

        $messages = $db->table('offer_messages om')
            ->select('om.*, u.name as sender_name')
            ->join('users u', 'u.id = om.sender_id', 'left')
            ->where('om.offer_id', $offerId)
            ->orderBy('om.created_at', 'ASC')
            ->get()->getResultArray();

        // Mark buyer messages as read
        $db->table('offer_messages')->where('offer_id', $offerId)->where('sender_role', 'buyer')->update(['is_read' => 1]);

        return $this->respond(['success' => true, 'data' => $messages]);
    }

    /**
     * POST /api/v1/seller/offer-messages/{offerId}/upload
     */
    public function uploadOfferMedia(int $offerId)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $offer = $db->table('offers')->where('id', $offerId)->where('seller_id', $jwtUser['user_id'])->get()->getRowArray();
        if (!$offer)
            return $this->respond(['success' => false, 'message' => 'Offer not found'], 404);

        $file = $this->request->getFile('file');
        if (!$file || !$file->isValid()) {
            return $this->respond(['success' => false, 'message' => 'No valid file uploaded'], 400);
        }

        $allowed = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf', 'mp4', 'mov'];
        if (!in_array(strtolower($file->getClientExtension()), $allowed)) {
            return $this->respond(['success' => false, 'message' => 'File type not allowed'], 400);
        }

        if ($file->getSize() > 10 * 1024 * 1024) {
            return $this->respond(['success' => false, 'message' => 'File too large. Max 10 MB.'], 400);
        }

        $uploadPath = FCPATH . 'uploads/chat/';
        if (!is_dir($uploadPath))
            mkdir($uploadPath, 0755, true);

        $newName = uniqid('chat_') . '.' . $file->getClientExtension();
        $file->move($uploadPath, $newName);

        $mediaUrl = 'uploads/chat/' . $newName;
        $caption = trim($this->request->getPost('message') ?? '');

        $db->table('offer_messages')->insert([
            'offer_id' => $offerId,
            'sender_id' => $jwtUser['user_id'],
            'sender_role' => 'seller',
            'message' => $caption ?: '',
            'media_url' => $mediaUrl,
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        $product = $db->table('products')->where('id', $offer['product_id'])->get()->getRowArray();
        $db->table('notifications')->insert([
            'user_id' => $offer['buyer_id'],
            'title' => 'Seller sent a file',
            'message' => 'Seller shared media on your offer for "' . ($product['title'] ?? '') . '".',
            'type' => 'offer',
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respond(['success' => true, 'media_url' => $mediaUrl]);
    }

    /**
     * POST /api/v1/seller/offer-messages/{offerId}
     */
    public function sendOfferMessage(int $offerId)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        // Check if seller is blocked
        $currentUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
        if ($currentUser && !empty($currentUser['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role has been restricted by the administrator.'], 403);
        }

        $body = $this->request->getJSON(true) ?? [];

        $offer = $db->table('offers')->where('id', $offerId)->where('seller_id', $jwtUser['user_id'])->get()->getRowArray();
        if (!$offer)
            return $this->respond(['success' => false, 'message' => 'Offer not found'], 404);

        $message = trim($body['message'] ?? '');
        if ($message === '')
            return $this->respond(['success' => false, 'message' => 'Message cannot be empty'], 400);

        $db->table('offer_messages')->insert([
            'offer_id' => $offerId,
            'sender_id' => $jwtUser['user_id'],
            'sender_role' => 'seller',
            'message' => $message,
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        $product = $db->table('products')->where('id', $offer['product_id'])->get()->getRowArray();
        $db->table('notifications')->insert([
            'user_id' => $offer['buyer_id'],
            'title' => 'New message from seller',
            'message' => 'Seller sent a message on your offer for "' . ($product['title'] ?? '') . '".',
            'type' => 'offer',
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respond(['success' => true, 'message' => 'Message sent']);
    }

    /**
     * POST /api/v1/seller/mark-dispatched/{orderId}
     */
    public function markDispatched(int $orderId)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $order = $db->table('orders')->where('id', $orderId)->where('seller_id', $jwtUser['user_id'])->get()->getRowArray();
        if (!$order)
            return $this->respond(['success' => false, 'message' => 'Order not found'], 404);
        if ($order['status'] !== 'confirmed')
            return $this->respond(['success' => false, 'message' => 'Order can only be dispatched after payment is received'], 400);

        $db->table('orders')->where('id', $orderId)->update(['status' => 'dispatched', 'dispatched_at' => date('Y-m-d H:i:s'), 'updated_at' => date('Y-m-d H:i:s')]);

        $db->table('order_status_history')->insert([
            'order_id' => $orderId,
            'status' => 'dispatched',
            'updated_by' => $jwtUser['user_id'],
            'remarks' => 'Marked as dispatched by seller',
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        $db->table('notifications')->insert([
            'user_id' => $order['buyer_id'],
            'title' => 'Order Dispatched',
            'message' => 'Your order #' . $orderId . ' has been dispatched!',
            'type' => 'order',
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respond(['success' => true, 'message' => 'Order marked as dispatched']);
    }

    /**
     * POST /api/v1/seller/confirm-delivery/{orderId}
     * Seller uploads a delivery photograph to confirm the order is delivered.
     */
    public function confirmDelivery(int $orderId)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $order = $db->table('orders')->where('id', $orderId)->where('seller_id', $jwtUser['user_id'])->get()->getRowArray();
        if (!$order)
            return $this->respond(['success' => false, 'message' => 'Order not found'], 404);
        if ($order['status'] !== 'dispatched')
            return $this->respond(['success' => false, 'message' => 'Order can only be confirmed after dispatching'], 400);

        $photo = $this->request->getFile('delivery_photo');
        if (!$photo || !$photo->isValid()) {
            return $this->respond(['success' => false, 'message' => 'A delivery photograph is required to confirm delivery'], 400);
        }

        $uploadPath = FCPATH . 'uploads/delivery/';
        if (!is_dir($uploadPath))
            mkdir($uploadPath, 0777, true);
        $newName = $photo->getRandomName();
        $photo->move($uploadPath, $newName);
        $photoPath = 'uploads/delivery/' . $newName;

        $db->table('orders')->where('id', $orderId)->update([
            'status' => 'delivered',
            'delivery_photo' => $photoPath,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        $db->table('order_status_history')->insert([
            'order_id' => $orderId,
            'status' => 'delivered',
            'updated_by' => $jwtUser['user_id'],
            'remarks' => 'Delivery confirmed by seller with photograph',
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        $db->table('notifications')->insert([
            'user_id' => $order['buyer_id'],
            'title' => 'Order Delivered',
            'message' => 'Your order #' . $orderId . ' has been delivered! You can now leave a review.',
            'type' => 'order',
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respond(['success' => true, 'message' => 'Delivery confirmed successfully']);
    }

    /**
     * POST /api/v1/seller/delete-product/{id}
     */
    public function deleteProduct(int $id)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        // Check if seller is blocked
        $currentUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
        if ($currentUser && !empty($currentUser['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role has been restricted by the administrator.'], 403);
        }

        $product = $db->table('products')->where('id', $id)->where('seller_id', $jwtUser['user_id'])->get()->getRowArray();
        if (!$product)
            return $this->respond(['success' => false, 'message' => 'Product not found'], 404);

        $hasOrders = $db->table('orders')->where('product_id', $id)->whereNotIn('status', ['cancelled', 'completed'])->countAllResults();
        if ($hasOrders > 0)
            return $this->respond(['success' => false, 'message' => 'Cannot delete product with active orders'], 400);

        $db->table('product_images')->where('product_id', $id)->delete();
        $db->table('offers')->where('product_id', $id)->where('status', 'pending')->update(['status' => 'cancelled']);
        $db->table('products')->where('id', $id)->delete();

        return $this->respond(['success' => true, 'message' => 'Product deleted']);
    }

    /**
     * POST /api/v1/seller/edit-product/{id}
     */
    public function editProduct(int $id)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        log_message('info', 'editProduct called for product_id: ' . $id . ' by user_id: ' . $jwtUser['user_id'] . ' role: ' . $jwtUser['role']);

        // Check if seller is blocked (only for regular sellers)
        $currentUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
        if (!in_array($jwtUser['role'], ['super_admin', 'admin', 'superadmin']) && $currentUser && !empty($currentUser['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role has been restricted by the administrator.'], 403);
        }

        // Admins/superadmins can edit any product, sellers can only edit their own
        if (in_array($jwtUser['role'], ['super_admin', 'admin', 'superadmin'])) {
            $product = $db->table('products')->where('id', $id)->get()->getRowArray();
        } else {
            $product = $db->table('products')->where('id', $id)->where('seller_id', $jwtUser['user_id'])->get()->getRowArray();
        }
        if (!$product)
            return $this->respond(['success' => false, 'message' => 'Product not found'], 404);

        // If the product has never been approved (still pending) or was rejected,
        // apply changes directly for ALL users — no edit request needed.
        // Edit requests are only for already-approved products.
        $productStatus = $product['status'] ?? 'pending';
        $isDirectEdit = in_array($productStatus, ['pending', 'rejected']);

        $data = $this->request->getPost() ?: $this->request->getJSON(true);
        // Gemini-F2_2026-11-28 START
        $locationErrors = self::validateLocationFields($data, false);
        if (!empty($locationErrors)) {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => $locationErrors], 422);
        }
        // Gemini-F2_2026-11-28 END
        // Gemini-F4_2026-11-28 START
        if (!isset($data['defects_declarations']) || trim((string) $data['defects_declarations']) === '') {
            return $this->respond([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => ['defects_declarations' => 'Any Defects / Declarations is required']
            ], 422);
        }
        // Gemini-F4_2026-11-28 END
        $processedData = $this->cleanProductData($data, $db);

        // Pricing Validation
        $v = $this->validatePricing($data);
        if (!$v['success'])
            return $this->respond($v, 422);

        // Gemini-B6_2026-12-20 START
        // OLD CODE — retained for reference
        // // Validate required attributes based on category/sub-category
        // $specifications = $data['specifications'] ?? null;
        // $specArray = is_string($specifications) ? json_decode($specifications, true) : $specifications;
        //
        // // Get category, sub-category, and listing type names from the data or existing product
        // $categoryName = $processedData['category'] ?? $product['category'] ?? '';
        // $subCategoryName = $processedData['sub_category'] ?? $product['sub_category'] ?? '';
        // $listingTypeCatName = $processedData['listing_type_category'] ?? $product['listing_type_category'] ?? '';
        //
        // // Fetch required attributes for this product's category/sub-category
        // $requiredAttributes = $this->getRequiredAttributes($db, $categoryName, $subCategoryName, $listingTypeCatName);
        //
        // if (!empty($requiredAttributes)) {
        //     if (!is_array($specArray) || empty($specArray)) {
        //         return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['specifications' => 'Required attributes are missing: ' . implode(', ', $requiredAttributes)]], 422);
        //     }
        //
        //     $missingAttributes = [];
        //     foreach ($requiredAttributes as $attrName) {
        //         if (!isset($specArray[$attrName]) || trim($specArray[$attrName]) === '') {
        //             $missingAttributes[] = $attrName;
        //         }
        //     }
        //
        //     if (!empty($missingAttributes)) {
        //         return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['specifications' => 'Required attributes are missing: ' . implode(', ', $missingAttributes)]], 422);
        //     }
        // }
        $specifications = $data['specifications'] ?? null;
        $specArray = is_string($specifications) ? json_decode($specifications, true) : $specifications;
        $categoryName = $processedData['category'] ?? $product['category'] ?? '';
        $subCategoryName = $processedData['sub_category'] ?? $product['sub_category'] ?? '';
        $listingTypeCatName = $processedData['listing_type_category'] ?? $product['listing_type_category'] ?? '';
        $specError = $this->validateProductSpecifications($db, $specArray, $categoryName, $subCategoryName, $listingTypeCatName);
        if ($specError !== null) {
            return $this->respond($specError, 422);
        }
        // Gemini-B6_2026-12-20 END

        // Validate brand listing type compatibility
        $orignalBrandId = $processedData['orignal_brand_id'] ?? $product['orignal_brand_id'] ?? null;
        $sellerBrandId = $processedData['brand_id'] ?? $product['brand_id'] ?? null;
        $listingTypeId = $processedData['listing_type_category'] ?? $product['listing_type_category'] ?? null;

        if (!empty($orignalBrandId) && !empty($listingTypeId)) {
            if (!$this->validateBrandListingType($db, 'orignal_brands', $orignalBrandId, $listingTypeId)) {
                return $this->respond([
                    'success' => false, 
                    'message' => 'The selected original brand is not available for this listing type. Please select a different brand or change the listing type.'
                ], 422);
            }
        }

        if (!empty($sellerBrandId) && !empty($listingTypeId)) {
            if (!$this->validateBrandListingType($db, 'brands', $sellerBrandId, $listingTypeId)) {
                return $this->respond([
                    'success' => false, 
                    'message' => 'The selected brand is not available for this listing type. Please select a different brand or change the listing type.'
                ], 422);
            }
        }

        // Handle new image uploads for edit request
        $tempImages = [];
        $files = $this->request->getFiles();
        $imageFiles = $files['product_images'] ?? $files['images'] ?? null;
        if ($imageFiles) {
            $uploadPath = FCPATH . 'uploads/products/temp/';
            if (!is_dir($uploadPath))
                mkdir($uploadPath, 0777, true);
            foreach ($imageFiles as $img) {
                if ($img && $img->isValid() && !$img->hasMoved()) {
                    $newName = $img->getRandomName();
                    $img->move($uploadPath, $newName);
                    $tempImages[] = 'uploads/products/temp/' . $newName;
                }
            }
        }

        // Handle retained and newly uploaded bill images (up to 2 files)
        $retainedBillImagesRaw = $this->request->getPost('retained_bill_images');
        $retainedBills = [];
        if ($retainedBillImagesRaw && is_string($retainedBillImagesRaw)) {
            $retainedBills = json_decode($retainedBillImagesRaw, true) ?: [];
        }

        $newBillImagePath = null;
        $billFiles = $files['bill_images'] ?? null;
        if ($billFiles && !is_array($billFiles)) {
            $billFiles = [$billFiles];
        }
        $billPaths = [];
        if ($billFiles) {
            $billUploadPath = FCPATH . 'uploads/bills/';
            if (!is_dir($billUploadPath))
                mkdir($billUploadPath, 0777, true);
            $count = count($retainedBills);
            foreach ($billFiles as $billFile) {
                if ($billFile && $billFile->isValid() && !$billFile->hasMoved() && $count < 2) {
                    $newName = $billFile->getRandomName();
                    try {
                        $billFile->move($billUploadPath, $newName);
                        $billPaths[] = 'uploads/bills/' . $newName;
                    } catch (\Exception $e) {
                        log_message('error', 'editProduct: failed to move bill file for product ' . $id . ' - ' . $e->getMessage());
                    }
                    $count++;
                }
            }
        }
        $finalBills = array_values(array_unique(array_merge($retainedBills, $billPaths)));
        $requestedHasBill = isset($data['has_bill']) ? (int)$data['has_bill'] : (int)($processedData['has_bill'] ?? 0);
        if ($requestedHasBill === 1 && empty($finalBills)) {
            return $this->respond([
                'success' => false,
                'message' => 'Please upload a bill image or uncheck "I have a bill".',
                'errors' => ['has_bill' => 'Please upload a bill image or uncheck "I have a bill".']
            ], 422);
        }
        if (!empty($finalBills)) {
            $newBillImagePath = count($finalBills) === 1 ? $finalBills[0] : json_encode($finalBills);
            $processedData['bill_image'] = $newBillImagePath;
            $processedData['has_bill'] = 1;
        } elseif ($retainedBillImagesRaw !== null || $billFiles !== null) {
            $processedData['bill_image'] = null;
            $processedData['has_bill'] = 0;
        }

        $deletedIds = $this->request->getPost('deleted_images_ids');
        if ($deletedIds && is_string($deletedIds)) {
            $deletedIdsArr = json_decode($deletedIds, true) ?: [];
        } else {
            $deletedIdsArr = [];
        }

        // Fetch image paths for deleted images to store with IDs
        $deletedImagesWithPaths = [];
        if (!empty($deletedIdsArr)) {
            $deletedImages = $db->table('product_images')
                ->where('product_id', $id)
                ->whereIn('id', $deletedIdsArr)
                ->get()->getResultArray();
            foreach ($deletedImages as $img) {
                $deletedImagesWithPaths[] = [
                    'id' => $img['id'],
                    'image_path' => $img['image_path']
                ];
            }
        }

        // ── DIRECT EDIT PATH (pending / rejected products) ──────────────────────
        // If the product has never been approved (still pending) or was rejected,
        // apply changes directly — no edit request, no admin review needed.
        if ($isDirectEdit) {
            // Apply processedData directly to the products table
            $directUpdate = $processedData;
            $directUpdate['updated_at'] = date('Y-m-d H:i:s');
            // Keep status as-is (pending stays pending so admin can still review the listing)
            $db->table('products')->where('id', $id)->update($directUpdate);

            // Handle image deletions directly
            if (!empty($deletedIdsArr)) {
                foreach ($deletedIdsArr as $imgId) {
                    $img = $db->table('product_images')->where('id', $imgId)->where('product_id', $id)->get()->getRowArray();
                    if ($img) {
                        $fullPath = FCPATH . $img['image_path'];
                        if (file_exists($fullPath)) @unlink($fullPath);
                        $db->table('product_images')->where('id', $imgId)->delete();
                    }
                }
            }

            // Move any newly uploaded temp images to permanent location
            if (!empty($tempImages)) {
                $permanentPath = FCPATH . 'uploads/products/';
                if (!is_dir($permanentPath)) mkdir($permanentPath, 0777, true);
                $maxOrder = (int)($db->table('product_images')->selectMax('display_order')->where('product_id', $id)->get()->getRowArray()['display_order'] ?? 0);
                foreach ($tempImages as $tempPath) {
                    $filename = basename($tempPath);
                    $dest = $permanentPath . $filename;
                    @rename(FCPATH . $tempPath, $dest);
                    $db->table('product_images')->insert([
                        'product_id'    => $id,
                        'image_path'    => 'uploads/products/' . $filename,
                        'display_order' => ++$maxOrder,
                        'created_at'    => date('Y-m-d H:i:s'),
                    ]);
                }
            }

            // Save new bill image directly to the product
            if ($newBillImagePath !== null) {
                $db->table('products')->where('id', $id)->update([
                    'bill_image' => $newBillImagePath,
                    'has_bill'   => 1,
                ]);
            }

            return $this->respond(['success' => true, 'message' => 'Product updated successfully']);
        }

        // ── EDIT REQUEST PATH (approved products) ────────────────────────────────
        // Check if there's already a pending edit request for this product

        // Inject new bill image into processedData so it is captured in the edit request
        if ($newBillImagePath !== null) {
            $processedData['bill_image'] = $newBillImagePath;
            $processedData['has_bill']   = 1;
        }

        $existingRequest = $db->table('product_edit_requests')
            ->where('product_id', $id)
            ->where('status', 'changesPending')
            ->get()->getRowArray();

        if ($existingRequest) {
            // Update existing pending request instead of creating a new one
            $existingData = json_decode($existingRequest['updated_data'] ?? '{}', true);
            $existingDeletedIds = json_decode($existingRequest['deleted_images_ids'] ?? '[]', true);

            // Merge deleted images - handle both old format (IDs only) and new format (with paths)
            $mergedDeletedIds = [];
            $existingIds = [];
            foreach ($existingDeletedIds as $item) {
                if (is_array($item) && isset($item['id'])) {
                    $existingIds[] = $item['id'];
                    $mergedDeletedIds[] = $item;
                } else {
                    $existingIds[] = $item;
                }
            }
            // Add new deleted images with paths
            foreach ($deletedImagesWithPaths as $newDeleted) {
                if (!in_array($newDeleted['id'], $existingIds)) {
                    $mergedDeletedIds[] = $newDeleted;
                }
            }

            // Merge new changes with existing changes - new values take precedence
            $mergedData = array_merge($existingData, $processedData);

            // Also merge temp images if there are new ones,
            // but first remove any temp images the seller explicitly deleted in this edit.
            $existingTempImages = json_decode($existingRequest['temp_images'] ?? '[]', true);
            $removedTempImages = [];
            $removedTempRaw = $this->request->getPost('removed_temp_images');
            if ($removedTempRaw && is_string($removedTempRaw)) {
                $removedTempImages = json_decode($removedTempRaw, true) ?: [];
            }
            // Strip any temp images the seller removed in this edit submission
            $filteredExistingTemp = array_values(array_filter($existingTempImages, function ($path) use ($removedTempImages) {
                return !in_array($path, $removedTempImages);
            }));
            $mergedTempImages = array_values(array_unique(array_merge($filteredExistingTemp, $tempImages)));

            $updateData = [
                'updated_data' => json_encode($mergedData),
                'temp_images' => json_encode($mergedTempImages),
                'deleted_images_ids' => json_encode($mergedDeletedIds),
                'updated_at' => date('Y-m-d H:i:s'),
            ];

            // Only set original_images_snapshot if it doesn't exist (first edit)
            if (empty($existingRequest['original_images_snapshot'])) {
                $currentImages = $db->table('product_images')->where('product_id', $id)->orderBy('display_order', 'ASC')->get()->getResultArray();
                $updateData['original_images_snapshot'] = json_encode(array_column($currentImages, 'image_path'));
            }

            $db->table('product_edit_requests')->where('id', $existingRequest['id'])->update($updateData);
        } else {
            // Create new edit request with snapshot of original product data
            $snapshotFields = [
                'title',
                'description',
                // Gemini-F4_2026-11-28 START
                'inclusions',
                'exclusions',
                'defects_declarations',
                // Gemini-F4_2026-11-28 END
                'listing_type',
                'listing_type_category',
                'product_type',
                'category',
                'sub_category',
                'color',
                'gender',
                'used_times',
                'usage_label',
                'original_price',
                'price',
                'rental_cost',
                'rental_deposit',
                'dispatch_address',
                'dispatch_city',
                'dispatch_state',
                'dispatch_pin_code',
                'has_bill',
                'bill_image',
                'specifications',
                'allow_alter_fitting',
                'brand_id',
                'orignal_brand_id',
            ];
            $snapshot = [];
            foreach ($snapshotFields as $field) {
                if (isset($product[$field])) {
                    $snapshot[$field] = $product[$field];
                }
            }
            // Include current images in snapshot
            $currentImages = $db->table('product_images')->where('product_id', $id)->orderBy('display_order', 'ASC')->get()->getResultArray();
            $snapshot['_images'] = array_column($currentImages, 'image_path');

            $db->table('product_edit_requests')->insert([
                'product_id' => $id,
                'seller_id' => $jwtUser['user_id'],
                'updated_data' => json_encode($processedData),
                'temp_images' => json_encode($tempImages),
                'deleted_images_ids' => json_encode($deletedImagesWithPaths),
                'previous_data' => json_encode($snapshot),
                'original_images_snapshot' => json_encode(array_column($currentImages, 'image_path')),
                'status' => 'changesPending',
                'created_at' => date('Y-m-d H:i:s'),
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
        }

        // Check if admin review is required
        $reviewSetting = $db->table('system_settings')->where('setting_key', 'product_approval_required')->get()->getRowArray();
        $reviewRequired = ($reviewSetting && ($reviewSetting['setting_value'] == '1' || $reviewSetting['setting_value'] == 'true'));

        // Set product edit_request to pending (1) so admins/superadmin see it in review queue
        // Also clear admin_remarks and ensure status is approved (not pending) so it doesn't appear in new uploads
        $updateData = [
            'edit_request' => 1,
            'admin_remarks' => null,
            'status' => 'approved',
            'updated_at' => date('Y-m-d H:i:s'),
        ];
        log_message('info', 'editProduct updating product_id: ' . $id . ' with data: ' . json_encode($updateData));
        $db->table('products')->where('id', $id)->update($updateData);
        log_message('info', 'editProduct update completed for product_id: ' . $id);

        // Notify all admins and super_admins about the pending edit request
        $admins = $db->table('users')
            ->whereIn('role', ['admin', 'super_admin'])
            ->where('is_blocked', 0)
            ->get()->getResultArray();
        foreach ($admins as $admin) {
            $db->table('notifications')->insert([
                'user_id' => $admin['id'],
                'title' => 'Product Edit Request',
                'message' => 'A seller has submitted an edit request for product "' . ($product['title'] ?? 'ID:' . $id) . '" and it is pending your review.',
                'type' => 'product_edit',
                'is_read' => 0,
                'created_at' => date('Y-m-d H:i:s'),
            ]);
        }

        return $this->respond([
            'success' => true,
            'message' => $reviewRequired ? 'Edit request submitted for admin approval' : 'Product updated successfully'
        ]);
    }

    /**
     * POST /api/v1/seller/update-product/{id}
     */
    public function updateProduct(int $id)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        log_message('info', 'updateProduct called for product_id: ' . $id . ' by user_id: ' . $jwtUser['user_id']);

        $product = $db->table('products')->where('id', $id)->get()->getRowArray();
        if (!$product)
            return $this->respond(['success' => false, 'message' => 'Product not found'], 404);

        // Check permissions: super_admin/admin can update any product, regular sellers can only update their own
        if (!in_array($jwtUser['role'], ['super_admin', 'admin', 'superadmin']) && $product['seller_id'] != $jwtUser['user_id']) {
            return $this->respond(['success' => false, 'message' => 'Unauthorized'], 403);
        }

        // Sellers can freely update pending/rejected products (no approval gate needed).

        // Check if admin review is required
        $reviewSetting = $db->table('system_settings')->where('setting_key', 'product_approval_required')->get()->getRowArray();
        $reviewRequired = ($reviewSetting && ($reviewSetting['setting_value'] == '1' || $reviewSetting['setting_value'] == 'true'));

        // Direct update for all users (status and snapshotting is handled below)
        $data = $this->request->getPost() ?: $this->request->getJSON(true);

        // Map frontend field names to backend expected names for validation
        $fieldMap = [
            'used_times' => 'times_used',
            'description' => 'condition_description',
        ];

        // Gemini-F2_2026-11-28 START
        // $mappedData = [];
        // foreach ($data as $key => $value) {
        //     $mappedKey = $fieldMap[$key] ?? $key;
        //     $mappedData[$mappedKey] = $value;
        // }
        $mappedData = [];
        foreach ($data as $key => $value) {
            $mappedKey = $fieldMap[$key] ?? $key;
            if (in_array($mappedKey, ['dispatch_state', 'dispatch_city'], true) && is_string($value)) {
                $value = self::normalizeLocationText($value);
            }
            // Gemini-F4_2026-11-28 START
            if (in_array($mappedKey, ['inclusions', 'exclusions', 'defects_declarations'], true) && is_string($value)) {
                $value = trim($value);
            }
            // Gemini-F4_2026-11-28 END
            $mappedData[$mappedKey] = $value;
        }
        // Gemini-F2_2026-11-28 END

        $rules = [
            'title' => 'required|min_length[3]|max_length[200]',
            'listing_type' => 'required|in_list[sell,rent]',
            'listing_type_category' => 'required',
            'product_type' => 'required',
            'category_id' => 'required',
            'original_price' => 'required|numeric|greater_than[0]',
            'times_used' => 'required|integer|greater_than_equal_to[0]',
            'condition_description' => 'required',
            // Gemini-F4_2026-11-28
            'defects_declarations' => 'required',
            'color' => 'required',
            'dispatch_address' => 'required|min_length[5]',
            'dispatch_state' => 'required|min_length[2]',
            'dispatch_city' => 'required|min_length[2]',
            'dispatch_pin_code' => 'required|regex_match[/^[0-9]{6}$/]',
        ];

        // Gemini-F4_2026-11-28 START
        // if (!$this->validate($rules, $mappedData)) {
        //     return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => $this->validator->getErrors()], 422);
        // }
        if (!$this->validate($rules, $mappedData)) {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => $this->validator->getErrors()], 422);
        }
        if (trim((string) ($mappedData['defects_declarations'] ?? '')) === '') {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['defects_declarations' => 'Any Defects / Declarations is required']], 422);
        }
        // Gemini-F4_2026-11-28 END

        // Gemini-F2_2026-11-28 START
        $locationErrors = self::validateLocationFields($mappedData, true);
        if (!empty($locationErrors)) {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => $locationErrors], 422);
        }
        // Gemini-F2_2026-11-28 END

        // Validate product images for update (ensure at least one image remains)
        $existingImages = $db->table('product_images')->where('product_id', $id)->countAllResults();
        $files = $this->request->getFiles();
        $imageFiles = $files['product_images'] ?? $files['images'] ?? null;
        $newImageCount = is_array($imageFiles) ? count($imageFiles) : 0;

        $deletedIds = $this->request->getPost('deleted_images_ids');
        $deletedCount = 0;
        if ($deletedIds && is_string($deletedIds)) {
            $deletedIdsArr = json_decode($deletedIds, true) ?: [];
            $deletedCount = count($deletedIdsArr);
        }

        if ($existingImages - $deletedCount + $newImageCount === 0) {
            return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['product_images' => 'At least one product image is required']], 422);
        }

        $updateData = $this->cleanProductData($data, $db);

        // Check if this is an image-only edit (no other product data changes)
        $files = $this->request->getFiles();
        $imageFiles = $files['product_images'] ?? $files['images'] ?? null;
        $deletedIds = $this->request->getPost('deleted_images_ids');
        $hasImageChanges = ($imageFiles && count($imageFiles) > 0) || ($deletedIds && !empty($deletedIds));
        $hasDataChanges = !empty($updateData) && count($updateData) > 0;

        // If review is required, use edit request workflow for sellers and admins.
        // EXCEPTION: If the product is still pending or rejected (not yet approved),
        // changes are always applied directly — no edit request needed for any role.
        $productStatus = $product['status'] ?? 'pending';
        $isUnapprovedProduct = in_array($productStatus, ['pending', 'rejected']);

        if ($reviewRequired && !in_array($jwtUser['role'], ['super_admin', 'superadmin']) && !$isUnapprovedProduct) {
            // Use the editProduct workflow instead - create edit request, don't modify actual product
            // The editProduct method will handle the data from the request directly
            return $this->editProduct($id);
        }

        // Pricing Validation
        $v = $this->validatePricing($data);
        if (!$v['success'])
            return $this->respond($v, 422);

        // Gemini-B6_2026-12-20 START
        // OLD CODE — retained for reference
        // // Validate required attributes based on category/sub-category
        // $specifications = $data['specifications'] ?? null;
        // $specArray = is_string($specifications) ? json_decode($specifications, true) : $specifications;
        //
        // // Get category, sub-category, and listing type names from the data or existing product
        // $categoryName = $updateData['category'] ?? $product['category'] ?? '';
        // $subCategoryName = $updateData['sub_category'] ?? $product['sub_category'] ?? '';
        // $listingTypeCatName = $updateData['listing_type_category'] ?? $product['listing_type_category'] ?? '';
        //
        // // Fetch required attributes for this product's category/sub-category
        // $requiredAttributes = $this->getRequiredAttributes($db, $categoryName, $subCategoryName, $listingTypeCatName);
        //
        // if (!empty($requiredAttributes)) {
        //     if (!is_array($specArray) || empty($specArray)) {
        //         return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['specifications' => 'Required attributes are missing: ' . implode(', ', $requiredAttributes)]], 422);
        //     }
        //
        //     $missingAttributes = [];
        //     foreach ($requiredAttributes as $attrName) {
        //         if (!isset($specArray[$attrName]) || trim($specArray[$attrName]) === '') {
        //             $missingAttributes[] = $attrName;
        //         }
        //     }
        //
        //     if (!empty($missingAttributes)) {
        //         return $this->respond(['success' => false, 'message' => 'Validation failed', 'errors' => ['specifications' => 'Required attributes are missing: ' . implode(', ', $missingAttributes)]], 422);
        //     }
        // }
        $specifications = $data['specifications'] ?? null;
        $specArray = is_string($specifications) ? json_decode($specifications, true) : $specifications;
        $categoryName = $updateData['category'] ?? $product['category'] ?? '';
        $subCategoryName = $updateData['sub_category'] ?? $product['sub_category'] ?? '';
        $listingTypeCatName = $updateData['listing_type_category'] ?? $product['listing_type_category'] ?? '';
        $specError = $this->validateProductSpecifications($db, $specArray, $categoryName, $subCategoryName, $listingTypeCatName);
        if ($specError !== null) {
            return $this->respond($specError, 422);
        }
        // Gemini-B6_2026-12-20 END

        // Validate brand listing type compatibility
        $orignalBrandId = $updateData['orignal_brand_id'] ?? $product['orignal_brand_id'] ?? null;
        $sellerBrandId = $updateData['brand_id'] ?? $product['brand_id'] ?? null;
        $listingTypeId = $updateData['listing_type_category'] ?? $product['listing_type_category'] ?? null;

        if (!empty($orignalBrandId) && !empty($listingTypeId)) {
            if (!$this->validateBrandListingType($db, 'orignal_brands', $orignalBrandId, $listingTypeId)) {
                return $this->respond([
                    'success' => false, 
                    'message' => 'The selected original brand is not available for this listing type. Please select a different brand or change the listing type.'
                ], 422);
            }
        }

        if (!empty($sellerBrandId) && !empty($listingTypeId)) {
            if (!$this->validateBrandListingType($db, 'brands', $sellerBrandId, $listingTypeId)) {
                return $this->respond([
                    'success' => false, 
                    'message' => 'The selected brand is not available for this listing type. Please select a different brand or change the listing type.'
                ], 422);
            }
        }

        $updateData['updated_at'] = date('Y-m-d H:i:s');

        // Snapshot current images BEFORE any deletions/uploads so previous_data can include them
        $existingImages = $db->table('product_images')->where('product_id', $id)->orderBy('display_order', 'ASC')->get()->getResultArray();
        $previousImagePaths = array_column($existingImages, 'image_path');

        // Handle file uploads
        $files = $this->request->getFiles();
        $imageFiles = $files['product_images'] ?? $files['images'] ?? null;

        // Get image settings
        $maxImages = (int) getSystemSetting('max_product_images', 2);
        $maxImageSizeMB = (float) getSystemSetting('max_image_size_mb', 2);
        $maxImageSizeBytes = $maxImageSizeMB * 1024 * 1024;

        if ($imageFiles) {
            // Validate image count
            $imageCount = is_array($imageFiles) ? count($imageFiles) : 1;
            if ($imageCount > $maxImages) {
                return $this->respond(['success' => false, 'message' => "Maximum {$maxImages} images allowed per product. You uploaded {$imageCount} images."], 422);
            }

            $uploadPath = FCPATH . 'uploads/products/';
            if (!is_dir($uploadPath))
                mkdir($uploadPath, 0777, true);

            foreach ($imageFiles as $file) {
                if ($file->isValid() && !$file->hasMoved()) {
                    // Validate image size
                    $imageSize = $file->getSize();
                    if ($imageSize > $maxImageSizeBytes) {
                        $imageSizeMB = round($imageSize / (1024 * 1024), 2);
                        return $this->respond(['success' => false, 'message' => "Image size exceeds maximum limit of {$maxImageSizeMB}MB. Your image is {$imageSizeMB}MB."], 422);
                    }

                    $newName = $file->getRandomName();
                    $file->move($uploadPath, $newName);

                    $db->table('product_images')->insert([
                        'product_id' => $id,
                        'image_path' => 'uploads/products/' . $newName,
                        'display_order' => 0,
                        'created_at' => date('Y-m-d H:i:s'),
                    ]);
                }
            }
        }

        // Determine if this edit request will be pending review.
        // Never create an edit request for unapproved (pending/rejected) products.
        $isPendingEdit = false;
        if (!$isUnapprovedProduct && !in_array($jwtUser['role'], ['super_admin', 'superadmin'])) {
            if ($jwtUser['role'] === 'admin' || $reviewRequired) {
                $isPendingEdit = true;
            }
        }

        // Handle image deletions
        $deletedIds = $this->request->getPost('deleted_images_ids');
        if ($deletedIds && is_string($deletedIds)) {
            $deletedIdsArr = json_decode($deletedIds, true) ?: [];
        } else {
            $deletedIdsArr = [];
        }

        // Fetch image paths for deleted images to store with IDs
        $deletedImagesWithPaths = [];
        if (!empty($deletedIdsArr) && $isPendingEdit) {
            $deletedImages = $db->table('product_images')
                ->where('product_id', $id)
                ->whereIn('id', $deletedIdsArr)
                ->get()->getResultArray();
            foreach ($deletedImages as $img) {
                $deletedImagesWithPaths[] = [
                    'id' => $img['id'],
                    'image_path' => $img['image_path']
                ];
            }
        }

        if (!empty($deletedIdsArr)) {
            $imagesToDelete = $db->table('product_images')->whereIn('id', $deletedIdsArr)->where('product_id', $id)->get()->getResultArray();
            foreach ($imagesToDelete as $img) {
                // Do not delete files physically from disk if this is a pending edit request
                // so the admin/superadmin can still review the before/after images in the comparison queue.
                if (!$isPendingEdit) {
                    $fullPath = FCPATH . $img['image_path'];
                    if (is_file($fullPath)) {
                        unlink($fullPath);
                    }
                }
            }
            $db->table('product_images')->whereIn('id', $deletedIdsArr)->where('product_id', $id)->delete();
        }

        // Initialize tempImages for admin edit request workflow
        $tempImages = [];

        // ── DIRECT APPLY for unapproved (pending/rejected) products ─────────────
        // For products that have never been approved, all edits by any role are
        // applied directly to the product — no edit request, no review needed.
        // (Image uploads/deletions already happened above; just apply data + bill)
        if ($isUnapprovedProduct) {
            // Keep status as pending — still awaiting first approval
            unset($updateData['status']);
            $updateData['edit_request'] = null;
            $updateData['pending_reason'] = null;

            // Handle retained and new bill image upload
            $retainedBillImagesRaw = $this->request->getPost('retained_bill_images');
            $retainedBills = [];
            if ($retainedBillImagesRaw && is_string($retainedBillImagesRaw)) {
                $retainedBills = json_decode($retainedBillImagesRaw, true) ?: [];
            }

            $billFilesArr = $this->request->getFiles()['bill_images'] ?? null;
            if ($billFilesArr && !is_array($billFilesArr)) {
                $billFilesArr = [$billFilesArr];
            }
            $billPaths = [];
            if ($billFilesArr) {
                $billUploadPath = FCPATH . 'uploads/bills/';
                if (!is_dir($billUploadPath)) mkdir($billUploadPath, 0777, true);
                $count = count($retainedBills);
                foreach ($billFilesArr as $billFile) {
                    if ($billFile && $billFile->isValid() && !$billFile->hasMoved() && $count < 2) {
                        $newName = $billFile->getRandomName();
                        $billFile->move($billUploadPath, $newName);
                        $billPaths[] = 'uploads/bills/' . $newName;
                        $count++;
                    }
                }
            }
            $finalBills = array_values(array_unique(array_merge($retainedBills, $billPaths)));
            $requestedHasBill = isset($data['has_bill']) ? (int)$data['has_bill'] : (int)($updateData['has_bill'] ?? 0);
            if ($requestedHasBill === 1 && empty($finalBills)) {
                return $this->respond([
                    'success' => false,
                    'message' => 'Please upload a bill image or uncheck "I have a bill".',
                    'errors' => ['has_bill' => 'Please upload a bill image or uncheck "I have a bill".']
                ], 422);
            }
            if (!empty($finalBills)) {
                $updateData['bill_image'] = count($finalBills) === 1 ? $finalBills[0] : json_encode($finalBills);
                $updateData['has_bill'] = 1;
            } elseif ($retainedBillImagesRaw !== null || $billFilesArr !== null) {
                $updateData['bill_image'] = null;
                $updateData['has_bill'] = 0;
            }

            $db->table('products')->where('id', $id)->update($updateData);
            return $this->respond(['success' => true, 'message' => 'Product updated successfully']);
        }

        // Status logic for APPROVED products only:
        // - super_admin: always auto-approved (clear pending_reason)
        // - admin: create product_edit_requests entry (shown separately from new uploads)
        // - seller / both / regular seller: goes to pending with reason 'seller_edit' or 'both_edit' if review is required, otherwise auto-approved.
        if (in_array($jwtUser['role'], ['super_admin', 'superadmin'])) {
            $updateData['status'] = 'approved';
            $updateData['pending_reason'] = null;
            $updateData['previous_data'] = null;
        } elseif ($jwtUser['role'] === 'admin') {
            // Admin edits: use same flow as seller - create product_edit_requests entry
            // and set product edit_request to pending (keep product approved)

            // Check if there's already a pending edit request for this product
            $existingRequest = $db->table('product_edit_requests')
                ->where('product_id', $id)
                ->where('status', 'changesPending')
                ->where('editor_role', 'admin')
                ->get()->getRowArray();

            if ($existingRequest) {
                // Update existing pending request instead of creating a new one
                $existingData = json_decode($existingRequest['updated_data'] ?? '{}', true);
                $existingDeletedIds = json_decode($existingRequest['deleted_images_ids'] ?? '[]', true);

                // Merge deleted images - handle both old format (IDs only) and new format (with paths)
                $mergedDeletedIds = [];
                $existingIds = [];
                foreach ($existingDeletedIds as $item) {
                    if (is_array($item) && isset($item['id'])) {
                        $existingIds[] = $item['id'];
                        $mergedDeletedIds[] = $item;
                    } else {
                        $existingIds[] = $item;
                    }
                }
                // Add new deleted images with paths
                foreach ($deletedImagesWithPaths as $newDeleted) {
                    if (!in_array($newDeleted['id'], $existingIds)) {
                        $mergedDeletedIds[] = $newDeleted;
                    }
                }

                // NEW APPROACH: Compare new data with ORIGINAL product state (from previous_data)
                $originalData = json_decode($existingRequest['previous_data'] ?? '{}', true);

                $accumulatedChanges = $existingData; // Start with existing changes
                foreach ($updateData as $key => $value) {
                    // Only add/update if different from original product
                    if (!isset($originalData[$key]) || $originalData[$key] != $value) {
                        $accumulatedChanges[$key] = $value;
                    }
                }
                $mergedData = $accumulatedChanges;

                // Also merge temp images if there are new ones
                $existingTempImages = json_decode($existingRequest['temp_images'] ?? '[]', true);
                $mergedTempImages = array_unique(array_merge($existingTempImages, $tempImages));

                $updateData = [
                    'updated_data' => json_encode($mergedData),
                    'temp_images' => json_encode($mergedTempImages),
                    'deleted_images_ids' => json_encode($mergedDeletedIds),
                    'updated_at' => date('Y-m-d H:i:s'),
                ];

                // Only set original_images_snapshot if it doesn't exist (first edit)
                if (empty($existingRequest['original_images_snapshot'])) {
                    $currentImages = $db->table('product_images')->where('product_id', $id)->orderBy('display_order', 'ASC')->get()->getResultArray();
                    $updateData['original_images_snapshot'] = json_encode(array_column($currentImages, 'image_path'));
                }

                $db->table('product_edit_requests')->where('id', $existingRequest['id'])->update($updateData);
            } else {
                // Create new edit request with snapshot of original product data
                $snapshotFields = [
                    'title',
                    'description',
                    // Gemini-F4_2026-11-28 START
                    'inclusions',
                    'exclusions',
                    'defects_declarations',
                    // Gemini-F4_2026-11-28 END
                    'listing_type',
                    'listing_type_category',
                    'product_type',
                    'category',
                    'sub_category',
                    'color',
                    'gender',
                    'used_times',
                    'usage_label',
                    'original_price',
                    'price',
                    'rental_cost',
                    'rental_deposit',
                    'dispatch_address',
                    'dispatch_city',
                    'dispatch_state',
                    'dispatch_pin_code',
                    'has_bill',
                    'bill_image',
                    'specifications',
                    'allow_alter_fitting',
                    'brand_id',
                    'orignal_brand_id',
                ];
                $snapshot = [];
                foreach ($snapshotFields as $field) {
                    if (isset($product[$field])) {
                        $snapshot[$field] = $product[$field];
                    }
                }
                $snapshot['_images'] = $previousImagePaths;

                $db->table('product_edit_requests')->insert([
                    'product_id' => $id,
                    'seller_id' => $product['seller_id'],
                    'updated_data' => json_encode($updateData),
                    'temp_images' => json_encode($tempImages),
                    'deleted_images_ids' => json_encode($deletedImagesWithPaths),
                    'previous_data' => json_encode($snapshot),
                    'original_images_snapshot' => json_encode($previousImagePaths),
                    'editor_role' => 'admin',
                    'editor_id' => $jwtUser['user_id'],
                    'status' => 'changesPending',
                    'created_at' => date('Y-m-d H:i:s'),
                    'updated_at' => date('Y-m-d H:i:s'),
                ]);
            }

            // Set product edit_request to pending (1) so superadmin sees it in review queue
            // Also clear admin_remarks and ensure status is approved
            $updateData = [
                'edit_request' => 1,
                'admin_remarks' => null,
                'status' => 'approved',
                'updated_at' => date('Y-m-d H:i:s'),
            ];

            // Notify all super_admins about the pending edit request
            $superAdmins = $db->table('users')
                ->whereIn('role', ['super_admin'])
                ->where('is_blocked', 0)
                ->get()->getResultArray();
            foreach ($superAdmins as $admin) {
                $db->table('notifications')->insert([
                    'user_id' => $admin['id'],
                    'title' => 'Product Edit Request',
                    'message' => 'An admin has submitted an edit request for product "' . ($product['title'] ?? 'ID:' . $id) . '" and it is pending your review.',
                    'type' => 'product_edit',
                    'is_read' => 0,
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
            }

            // Update product with edit_request = pending
            $db->table('products')->where('id', $id)->update($updateData);

            return $this->respond(['success' => true, 'message' => 'Edit request submitted for approval']);
        } elseif ($reviewRequired) {
            $updateData['status'] = 'pending';
            $roleReason = ($jwtUser['role'] === 'both') ? 'both_edit' : 'seller_edit';
            $updateData['pending_reason'] = $roleReason;
        } else {
            $updateData['status'] = 'approved';
            $updateData['pending_reason'] = null;
            $updateData['previous_data'] = null;
        }

        if ($isPendingEdit && $jwtUser['role'] !== 'admin') {
            // Preserve existing previous_data if it exists (from a previous pending edit)
            // This ensures superadmin sees comparison with original state, not just the most recent edit
            if (!empty($product['previous_data'])) {
                $updateData['previous_data'] = $product['previous_data'];
            } else {
                // Snapshot the key fields BEFORE overwriting, so admins can see what changed
                $snapshotFields = [
                    'title',
                    'description',
                    // Gemini-F4_2026-11-28 START
                    'inclusions',
                    'exclusions',
                    'defects_declarations',
                    // Gemini-F4_2026-11-28 END
                    'listing_type',
                    'listing_type_category',
                    'product_type',
                    'category',
                    'sub_category',
                    'color',
                    'gender',
                    'used_times',
                    'original_price',
                    'price',
                    'rental_cost',
                    'rental_deposit',
                    'dispatch_address',
                    'dispatch_city',
                    'dispatch_state',
                    'dispatch_pin_code',
                    'has_bill',
                    'bill_image',
                    'specifications',
                    'allow_alter_fitting',
                    'brand_id',
                    'orignal_brand_id',
                ];
                $snapshot = [];
                foreach ($snapshotFields as $field) {
                    if (isset($product[$field])) {
                        $snapshot[$field] = $product[$field];
                    }
                }
                // Include previous images in snapshot so admin can compare before/after
                $snapshot['_images'] = $previousImagePaths;
                $updateData['previous_data'] = json_encode($snapshot);
            }

            // Set edit_request to pending (1)
            $updateData['edit_request'] = 1;
            // Clear admin_remarks when submitting new edit
            $updateData['admin_remarks'] = null;
            // Reset status to approved if it was rejected_changes from old logic
            if ($product['status'] === 'rejected_changes') {
                $updateData['status'] = 'approved';
            }

            // Notify all admins and super_admins about the pending edit request
            $admins = $db->table('users')
                ->whereIn('role', ['admin', 'super_admin'])
                ->where('is_blocked', 0)
                ->get()->getResultArray();
            foreach ($admins as $admin) {
                $db->table('notifications')->insert([
                    'user_id' => $admin['id'],
                    'title' => 'Product Edit Request',
                    'message' => 'A user has submitted an edit request for product "' . ($product['title'] ?? 'ID:' . $id) . '" and it is pending your review.',
                    'type' => 'product_edit',
                    'is_read' => 0,
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
            }
        } else {
            // Not a pending edit, clear edit_request
            $updateData['edit_request'] = null;
        }

        // Update product
        $db->table('products')->where('id', $id)->update($updateData);

        // Gemini-F2_2026-11-28 START
        // Add custom "Others" location only when update results in an immediately approved product.
        $effectiveStatus = $updateData['status'] ?? $product['status'] ?? 'pending';
        if (!$isPendingEdit && $effectiveStatus === 'approved') {
            self::syncAllowedLocation(
                $db,
                $updateData['dispatch_state'] ?? $product['dispatch_state'] ?? '',
                $updateData['dispatch_city'] ?? $product['dispatch_city'] ?? '',
                true
            );
        }
        // Gemini-F2_2026-11-28 END

        $message = $isPendingEdit ? 'Edit request submitted for admin approval' : 'Product updated successfully';
        return $this->respond(['success' => true, 'message' => $message]);
    }

    /**
     * GET /api/v1/seller/product/{id}
     */
    public function productDetail(int $id)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $builder = $db->table('products')->where('id', $id);

        // Admins and super admins can view any product
        if (!in_array($jwtUser['role'], ['admin', 'super_admin'])) {
            $builder->where('seller_id', $jwtUser['user_id']);
        }

        $product = $builder->get()->getRowArray();
        if (!$product)
            return $this->respond(['success' => false, 'message' => 'Product not found'], 404);

        $images = $db->table('product_images')->where('product_id', $id)->orderBy('display_order', 'ASC')->get()->getResultArray();

        // Check if there is a pending edit request for this product
        $pendingRequest = $db->table('product_edit_requests')
            ->where('product_id', $id)
            ->where('status', 'changesPending')
            ->orderBy('created_at', 'DESC')
            ->get()->getRowArray();

        if ($pendingRequest) {
            $updatedData = json_decode($pendingRequest['updated_data'] ?? '{}', true) ?: [];
            foreach ($updatedData as $k => $v) {
                if ($v !== null) {
                    $product[$k] = $v;
                }
            }

            // Overlay image changes (deleted & temp images)
            $tempImages = json_decode($pendingRequest['temp_images'] ?? '[]', true) ?: [];
            $deletedIds = json_decode($pendingRequest['deleted_images_ids'] ?? '[]', true) ?: [];

            if (!empty($deletedIds)) {
                $deletedIdList = [];
                foreach ($deletedIds as $del) {
                    if (is_numeric($del)) {
                        $deletedIdList[] = (int)$del;
                    } elseif (is_array($del) && isset($del['id'])) {
                        $deletedIdList[] = (int)$del['id'];
                    }
                }
                if (!empty($deletedIdList)) {
                    $images = array_values(array_filter($images, function($img) use ($deletedIdList) {
                        return !in_array((int)($img['id'] ?? 0), $deletedIdList, true);
                    }));
                }
            }

            if (!empty($tempImages)) {
                foreach ($tempImages as $tempPath) {
                    $images[] = [
                        'id' => null,
                        'product_id' => $id,
                        'image_path' => $tempPath,
                        'display_order' => count($images) + 1,
                    ];
                }
            }
        }

        return $this->respond(['success' => true, 'data' => array_merge($product, ['images' => $images])]);
    }

    /**
     * POST /api/v1/seller/report-user/:id
     * Seller reports a buyer. Auto-suspends after 3 reports in 7 days.
     */
    public function reportUser(int $reportedId)
    {
        $jwtUser = $this->request->jwt_user;
        $reporter = (int) $jwtUser['user_id'];
        $db = \Config\Database::connect();

        if ($reporter === $reportedId) {
            return $this->respond(['success' => false, 'message' => 'You cannot report yourself'], 400);
        }

        $reported = $db->table('users')->where('id', $reportedId)->get()->getRowArray();
        if (!$reported) {
            return $this->respond(['success' => false, 'message' => 'User not found'], 404);
        }
        if (in_array($reported['role'] ?? '', ['admin', 'super_admin'])) {
            return $this->respond(['success' => false, 'message' => 'Cannot report an admin'], 400);
        }

        $reason = trim($this->request->getPost('reason') ?? '');
        if (empty($reason)) {
            return $this->respond(['success' => false, 'message' => 'A reason is required'], 400);
        }

        // Prevent duplicate report within 7 days
        $alreadyReported = $db->table('user_reports')
            ->where('reporter_id', $reporter)
            ->where('reported_id', $reportedId)
            ->where('created_at >=', date('Y-m-d H:i:s', strtotime('-7 days')))
            ->countAllResults();
        if ($alreadyReported > 0) {
            return $this->respond(['success' => false, 'message' => 'You have already reported this user in the past 7 days'], 400);
        }

        // Assign to a random admin or superadmin
        $admins = $db->table('users')
            ->whereIn('role', ['admin', 'super_admin'])
            ->where('is_blocked', 0)
            ->get()->getResultArray();
        $assignedAdminId = !empty($admins) ? $admins[array_rand($admins)]['id'] : null;

        $db->table('user_reports')->insert([
            'reporter_id' => $reporter,
            'reported_id' => $reportedId,
            'reporter_role' => 'seller',
            'reason' => $reason,
            'status' => 'pending',
            'assigned_admin_id' => $assignedAdminId,
            'created_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        // Count reports against this user in the last 7 days
        $weeklyReports = $db->table('user_reports')
            ->where('reported_id', $reportedId)
            ->where('created_at >=', date('Y-m-d H:i:s', strtotime('-7 days')))
            ->countAllResults();

        if ($weeklyReports >= 3 && !$reported['is_suspended']) {
            $db->table('users')->where('id', $reportedId)->update([
                'is_suspended' => 1,
                'suspended_at' => date('Y-m-d H:i:s'),
                'suspension_reason' => 'Auto-suspended: received ' . $weeklyReports . ' reports within 7 days.',
                'updated_at' => date('Y-m-d H:i:s'),
            ]);

            // Notify all admins about the auto-suspension
            foreach ($admins as $admin) {
                $db->table('notifications')->insert([
                    'user_id' => $admin['id'],
                    'title' => 'User Auto-Suspended',
                    'message' => 'User "' . $reported['name'] . '" has been auto-suspended after receiving ' . $weeklyReports . ' reports in 7 days.',
                    'type' => 'user_suspended',
                    'is_read' => 0,
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
            }
        } elseif ($assignedAdminId) {
            // Notify the assigned admin
            $db->table('notifications')->insert([
                'user_id' => $assignedAdminId,
                'title' => 'New User Report',
                'message' => 'A seller reported user "' . $reported['name'] . '". Reason: ' . substr($reason, 0, 100),
                'type' => 'user_report',
                'is_read' => 0,
                'created_at' => date('Y-m-d H:i:s'),
            ]);
        }

        return $this->respond(['success' => true, 'message' => 'Report submitted successfully']);
    }

    /**
     * POST /api/v1/seller/rate-buyer
     * Body: { offer_id, rating }
     */
    public function rateBuyer()
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $db = \Config\Database::connect();

        $user = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
        if ($jwtUser['role'] !== 'super_admin' && (int) ($user['blocked_seller'] ?? 0) === 1) {
            return $this->respond(['success' => false, 'message' => 'Your seller role is currently blocked. Access restricted.'], 403);
        }

        $data = $this->request->getPost() ?: $this->request->getJSON(true);
        $offerId = $data['offer_id'] ?? null;
        $rating = (float) ($data['rating'] ?? 5.0);

        if ($rating < 1 || $rating > 5) {
            return $this->respond(['success' => false, 'message' => 'Rating must be between 1 and 5'], 400);
        }

        $offer = $db->table('offers')->where('id', $offerId)->get()->getRowArray();
        if (!$offer || $offer['seller_id'] != $userId) {
            return $this->respond(['success' => false, 'message' => 'Invalid offer'], 404);
        }
        if ($offer['status'] !== 'accepted') {
            return $this->respond(['success' => false, 'message' => 'Offer must be accepted before rating'], 400);
        }
        if (isset($offer['seller_rated_buyer']) && $offer['seller_rated_buyer']) {
            return $this->respond(['success' => false, 'message' => 'You have already rated this buyer'], 400);
        }

        $limitSetting = $db->table('system_settings')->where('setting_key', 'seller_rating_period_days')->get()->getRowArray();
        $ratingPeriod = $limitSetting ? (float) $limitSetting['setting_value'] : 7;

        if (!empty($offer['accepted_at'])) {
            if (time() > strtotime($offer['accepted_at']) + ($ratingPeriod * 86400)) {
                return $this->respond(['success' => false, 'message' => 'Rating window has expired'], 400);
            }
        }

        $buyerId = $offer['buyer_id'];
        $buyer = $db->table('users')->where('id', $buyerId)->get()->getRowArray();
        $oldCount = (int) ($buyer['buyer_rating_count'] ?? 0);
        $oldAvg = (float) ($buyer['buyer_rating_avg'] ?? 0);
        $newCount = $oldCount + 1;
        $newAvg = (($oldAvg * $oldCount) + $rating) / $newCount;

        $db->transStart();
        $db->table('offers')->where('id', $offerId)->update(['seller_rated_buyer' => 1]);
        $db->table('users')->where('id', $buyerId)->update([
            'buyer_rating_avg' => round($newAvg, 2),
            'buyer_rating_count' => $newCount,
        ]);
        $db->table('reviews')->insert([
            'reviewer_id' => $userId,
            'reviewed_id' => $buyerId,
            'product_id' => $offer['product_id'],
            'reviewer_type' => 'seller',
            'rating' => (int) round($rating),
            'comment' => 'Seller rated buyer star: ' . $rating,
            'review_type' => 'buyer_rating',
            'created_at' => date('Y-m-d H:i:s'),
        ]);
        $db->transComplete();

        if ($db->transStatus() === false) {
            return $this->respond(['success' => false, 'message' => 'Failed to save rating'], 500);
        }

        return $this->respond(['success' => true, 'message' => 'Buyer rated successfully!']);
    }
    /**
     * Helper to clean and map product data from request to database fields
     */
    private function cleanProductData(array $data, &$db): array
    {
        $updateData = [];
        $fieldMap = [
            'times_used' => 'used_times',
            'condition_description' => 'description',
        ];

        // Resolve names for IDs
        if (!empty($data['category_id'])) {
            $cat = $db->table('categories')->where('id', $data['category_id'])->get()->getRowArray();
            if ($cat)
                $updateData['category'] = $cat['category_name'];
        }
        if (!empty($data['sub_category_id'])) {
            $subCat = $db->table('sub_categories')->where('id', $data['sub_category_id'])->get()->getRowArray();
            if ($subCat)
                $updateData['sub_category'] = $subCat['name'];
        }
        if (!empty($data['listing_type_category'])) {
            $lt = $db->table('listing_types')->where('id', $data['listing_type_category'])->get()->getRowArray();
            if ($lt)
                $updateData['listing_type_category'] = $lt['type_name'];
        }
        if (!empty($data['product_type'])) {
            $pt = $db->table('product_types')->where('id', $data['product_type'])->get()->getRowArray();
            if ($pt)
                $updateData['product_type'] = $pt['name'];
        }

        foreach ($data as $key => $value) {
            // Skip keys we already handled or that shouldn't be in products table
            // Gemini-F2_2026-11-28 START
            // if (in_array($key, ['category_id', 'sub_category_id', 'listing_type_category', 'product_type', 'images', 'product_images', 'jwt_user', 'deleted_images_ids', 'temp_images', 'bill_images', 'retained_bill_images', 'removed_temp_images', 'retained_images']))
            //     continue;
            if (in_array($key, ['category_id', 'sub_category_id', 'listing_type_category', 'product_type', 'images', 'product_images', 'jwt_user', 'deleted_images_ids', 'temp_images', 'bill_images', 'retained_bill_images', 'removed_temp_images', 'retained_images', 'dispatch_state_mode', 'dispatch_city_mode', 'custom_dispatch_state', 'custom_dispatch_city']))
                continue;
            // Gemini-F2_2026-11-28 END

            $dbKey = $fieldMap[$key] ?? $key;

            // Handle boolean/checkbox fields and specifications
            // Gemini-F4_2026-11-28 START
            // if ($key === 'has_bill' || $key === 'allow_alter_fitting') {
            //     $updateData[$dbKey] = $value ? 1 : 0;
            // } elseif ($key === 'specifications') {
            //     $updateData[$dbKey] = is_array($value) || is_object($value) ? json_encode($value) : $value;
            // } else {
            //     $updateData[$dbKey] = $value;
            // }
            if ($key === 'has_bill' || $key === 'allow_alter_fitting') {
                $updateData[$dbKey] = $value ? 1 : 0;
            } elseif ($key === 'specifications') {
                $updateData[$dbKey] = is_array($value) || is_object($value) ? json_encode($value) : $value;
            } elseif (in_array($dbKey, ['inclusions', 'exclusions'], true)) {
                $trimmed = is_string($value) ? trim($value) : '';
                $updateData[$dbKey] = $trimmed !== '' ? $trimmed : null;
            } elseif ($dbKey === 'defects_declarations') {
                $updateData[$dbKey] = is_string($value) ? trim($value) : '';
            } else {
                $updateData[$dbKey] = $value;
            }
            // Gemini-F4_2026-11-28 END
        }

        // Gemini-F2_2026-11-28 START
        if (isset($updateData['dispatch_state']) || isset($updateData['dispatch_city'])) {
            [$resolvedState, $resolvedCity] = self::syncAllowedLocation(
                $db,
                (string)($updateData['dispatch_state'] ?? ''),
                (string)($updateData['dispatch_city'] ?? ''),
                false
            );
            if (isset($updateData['dispatch_state'])) {
                $updateData['dispatch_state'] = $resolvedState;
            }
            if (isset($updateData['dispatch_city'])) {
                $updateData['dispatch_city'] = $resolvedCity;
            }
        }
        // Gemini-F2_2026-11-28 END

        return $updateData;
    }

    // Gemini-F2_2026-11-28 START
    /**
     * Normalize whitespace in a user-entered location name.
     */
    public static function normalizeLocationText(string $value): string
    {
        $clean = strip_tags($value);
        $clean = preg_replace('/\s+/', ' ', trim($clean));
        return $clean ?? '';
    }

    /**
     * Format a newly introduced location name cleanly while preserving intentional mixed casing.
     */
    private static function formatLocationLabel(string $value): string
    {
        $clean = self::normalizeLocationText($value);
        if ($clean === '') {
            return '';
        }
        $lower = function_exists('mb_strtolower') ? mb_strtolower($clean, 'UTF-8') : strtolower($clean);
        $upper = function_exists('mb_strtoupper') ? mb_strtoupper($clean, 'UTF-8') : strtoupper($clean);
        if ($clean === $lower || $clean === $upper) {
            return function_exists('mb_convert_case')
                ? mb_convert_case($clean, MB_CASE_TITLE, 'UTF-8')
                : ucwords($lower);
        }
        return $clean;
    }

    /**
     * Validate dispatch_state and dispatch_city inputs (rejecting blank, literal "others", or unsafe chars).
     */
    public static function validateLocationFields(array $data, bool $requireBoth = true): array
    {
        $errors = [];
        foreach (['dispatch_state' => 'State', 'dispatch_city' => 'City'] as $field => $label) {
            $present = array_key_exists($field, $data);
            if (!$present) {
                if ($requireBoth) {
                    $errors[$field] = "{$label} is required";
                }
                continue;
            }

            $val = self::normalizeLocationText((string)($data[$field] ?? ''));
            $len = function_exists('mb_strlen') ? mb_strlen($val, 'UTF-8') : strlen($val);
            if ($val === '' || $len < 2) {
                $errors[$field] = "{$label} must be at least 2 characters";
            } elseif ($len > 100) {
                $errors[$field] = "{$label} must not exceed 100 characters";
            } elseif (in_array(strtolower($val), ['other', 'others'], true)) {
                $errors[$field] = "Please enter a valid {$label} name instead of '{$val}'";
            } elseif (!preg_match('/^[\p{L}0-9\s\.\-\&\'\(\)\/,]+$/u', $val)) {
                $errors[$field] = "{$label} contains invalid characters";
            }
        }
        return $errors;
    }

    /**
     * Fetch active States and State->City options from allowed_locations for upload/edit dropdowns.
     */
    public static function getLocationMasterOptions($db): array
    {
        if (!$db->tableExists('allowed_locations')) {
            return ['states' => [], 'state_cities' => []];
        }

        $rows = $db->table('allowed_locations')
            ->select('state, city')
            ->where('is_active', 1)
            ->orderBy('state', 'ASC')
            ->orderBy('city', 'ASC')
            ->get()
            ->getResultArray();

        $stateLabels = [];
        $stateCitiesMap = [];

        foreach ($rows as $row) {
            $rawState = self::normalizeLocationText((string)($row['state'] ?? ''));
            $rawCity = self::normalizeLocationText((string)($row['city'] ?? ''));
            if ($rawState === '') {
                continue;
            }
            $stateKey = strtolower($rawState);
            if (!isset($stateLabels[$stateKey])) {
                $stateLabels[$stateKey] = $rawState;
                $stateCitiesMap[$stateKey] = [];
            }
            if ($rawCity !== '') {
                $cityKey = strtolower($rawCity);
                if (!isset($stateCitiesMap[$stateKey][$cityKey])) {
                    $stateCitiesMap[$stateKey][$cityKey] = $rawCity;
                }
            }
        }

        $states = array_values($stateLabels);
        natcasesort($states);
        $states = array_values($states);

        $stateCities = [];
        foreach ($stateLabels as $sKey => $sLabel) {
            $cities = array_values($stateCitiesMap[$sKey]);
            natcasesort($cities);
            $stateCities[$sLabel] = array_values($cities);
        }

        return [
            'states' => $states,
            'state_cities' => $stateCities,
        ];
    }

    /**
     * Resolve canonical State/City casing from allowed_locations and optionally insert missing pairs
     * once approved (or auto-approved) by Admin / SuperAdmin.
     */
    public static function syncAllowedLocation($db, ?string $state, ?string $city, bool $insertIfMissing = false, string $country = 'India'): array
    {
        $cleanState = self::normalizeLocationText((string)$state);
        $cleanCity = self::normalizeLocationText((string)$city);

        if ($cleanState === '' && $cleanCity === '') {
            return ['', ''];
        }

        $hasTable = $db->tableExists('allowed_locations');
        $resolvedState = self::formatLocationLabel($cleanState);
        $resolvedCity = self::formatLocationLabel($cleanCity);

        if (!$hasTable) {
            return [$resolvedState, $resolvedCity];
        }

        // Reuse existing canonical state label if present case-insensitively
        if ($cleanState !== '') {
            $stateRow = $db->query(
                "SELECT state FROM allowed_locations WHERE LOWER(TRIM(state)) = ? ORDER BY is_active DESC, id ASC LIMIT 1",
                [strtolower($cleanState)]
            )->getRowArray();
            if ($stateRow && !empty($stateRow['state'])) {
                $resolvedState = self::normalizeLocationText($stateRow['state']);
            }
        }

        // Reuse existing canonical city label if exact (state, city) pair already exists
        if ($cleanState !== '' && $cleanCity !== '') {
            $pairRow = $db->query(
                "SELECT state, city FROM allowed_locations WHERE LOWER(TRIM(state)) = ? AND LOWER(TRIM(city)) = ? ORDER BY is_active DESC, id ASC LIMIT 1",
                [strtolower($resolvedState), strtolower($cleanCity)]
            )->getRowArray();

            if ($pairRow) {
                return [
                    self::normalizeLocationText($pairRow['state']),
                    self::normalizeLocationText($pairRow['city']),
                ];
            }

            if ($insertIfMissing) {
                $db->table('allowed_locations')->insert([
                    'country'    => $country,
                    'pin_code'   => null,
                    'state'      => $resolvedState,
                    'city'       => $resolvedCity,
                    'is_active'  => 1,
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
            }
        }

        return [$resolvedState, $resolvedCity];
    }
    // Gemini-F2_2026-11-28 END

    /* ═══════════════════════════════════════════════════════════
       SUBSCRIPTION PAYMENT — seller plans via PhonePe
    ═══════════════════════════════════════════════════════════ */

    /**
     * GET /api/v1/seller/plan-checkout-details/:id
     */
    public function planCheckoutDetails(int $planId)
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $db = \Config\Database::connect();

        $plan = $db->table('subscription_plans')
            ->where(['id' => $planId, 'is_active' => 1, 'user_type' => 'seller'])
            ->get()->getRowArray();
        if (!$plan)
            return $this->respond(['success' => false, 'message' => 'Plan not found or inactive'], 404);

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();

        // 1. Account global block check
        if (!empty($user['is_blocked'])) {
            return $this->respond(['success' => false, 'message' => 'Your account is blocked. Please contact support.'], 403);
        }

        // 2. Check if seller role is explicitly blocked by superadmin
        if (!empty($user['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role is blocked by superadmin. You cannot purchase a seller subscription plan.'], 403);
        }

        // 3. User role/type check (unblocked admins/superadmins are exempt from user_type restriction)
        $userRole = $user['role'] ?? '';
        $userType = $user['user_type'] ?? '';
        $isGlobalAdmin = in_array($userRole, ['admin', 'super_admin', 'superadmin']) || in_array($userType, ['admin', 'super_admin', 'superadmin']);

        if (!$isGlobalAdmin) {
            if ($userRole !== 'seller' && $userType !== 'seller' && $userType !== 'both') {
                return $this->respond(['success' => false, 'message' => 'Seller subscription plan requires seller role. Please enable seller role to purchase this plan.'], 403);
            }
        }

        $chargeModel = new \App\Models\PlatformChargeModel();
        $activeCharges = $chargeModel->getActiveCharges();
        $chargeBreakdown = [];
        $totalCharges = 0;
        foreach ($activeCharges as $charge) {
            $amt = $charge['charge_type'] === 'percentage'
                ? ($plan['price'] * $charge['charge_value']) / 100
                : (float) $charge['charge_value'];
            $chargeBreakdown[] = [
                'name' => $charge['charge_name'],
                'type' => $charge['charge_type'],
                'value' => $charge['charge_value'],
                'amount' => $amt,
            ];
            $totalCharges += $amt;
        }

        $referralDiscount = 0;
        $referralBalance = (float) ($user['referral_balance'] ?? 0);
        $expiry = $user['referral_expires_at'] ?? null;
        if ($expiry && $expiry !== '0000-00-00 00:00:00' && strtotime($expiry) <= time()) {
            $referralBalance = 0.0;
        }

        $settingsRows = $db->table('system_settings')
            ->whereIn('setting_key', ['referral_max_discount_percent', 'referral_min_purchase'])
            ->get()->getResultArray();
        $cfg = [];
        foreach ($settingsRows as $s)
            $cfg[$s['setting_key']] = $s['setting_value'];

        $maxPercent = (float) ((isset($cfg['referral_max_discount_percent']) && $cfg['referral_max_discount_percent'] !== '') ? $cfg['referral_max_discount_percent'] : 50);
        $minPurchase = (float) ((isset($cfg['referral_min_purchase']) && $cfg['referral_min_purchase'] !== '') ? $cfg['referral_min_purchase'] : 0);

        log_message('error', "Referral check - Balance: {$referralBalance}, Expiry: {$expiry}, Plan Price: {$plan['price']}, Min Purchase: {$minPurchase}, Max Percent: {$maxPercent}");

        if ($referralBalance > 0 && (float) $plan['price'] >= $minPurchase) {
            if (!$expiry || $expiry === '' || $expiry === '0000-00-00 00:00:00' || strtotime($expiry) > time()) {
                // Referral Credit = (Rewards Earned * Max Discount Usage (%)) / 100
                $rawDiscount = round($referralBalance * $maxPercent / 100, 2);
                $referralDiscount = min($rawDiscount, (float) $plan['price']);
                log_message('error', "Referral discount applied - Raw discount: {$rawDiscount}, Final discount: {$referralDiscount}");
            } else {
                log_message('error', "Referral expired - Expiry: {$expiry}, Current time: " . date('Y-m-d H:i:s'));
            }
        } else {
            log_message('error', "Referral conditions not met - Balance > 0: " . ($referralBalance > 0 ? 'yes' : 'no') . ", Plan price >= Min purchase: " . ((float) $plan['price'] >= $minPurchase ? 'yes' : 'no'));
        }

        $total = max(0, (float) $plan['price'] + $totalCharges - $referralDiscount);

        return $this->respond([
            'success' => true,
            'data' => [
                'plan' => $plan,
                'user' => [
                    'name' => $user['name'],
                    'email' => $user['email'],
                    'mobile' => $user['mobile'] ?? '',
                    'address' => $user['address'] ?? '',
                ],
                'charge_breakdown' => $chargeBreakdown,
                'total_charges' => $totalCharges,
                'referral_discount' => $referralDiscount,
                'referral_min_purchase' => $minPurchase,
                'total_referral_balance' => $referralBalance,
                'total' => $total,
                'debug' => [
                    'referral_balance' => $referralBalance,
                    'referral_expiry' => $expiry,
                    'plan_price' => (float) $plan['price'],
                    'min_purchase' => $minPurchase,
                    'max_percent' => $maxPercent,
                    'balance_check' => $referralBalance > 0 ? 'yes' : 'no',
                    'price_check' => (float) $plan['price'] >= $minPurchase ? 'yes' : 'no',
                    'expiry_check' => (!$expiry || $expiry === '' || $expiry === '0000-00-00 00:00:00' || strtotime($expiry) > time()) ? 'valid' : 'expired',
                    'current_time' => date('Y-m-d H:i:s'),
                ],
            ],
        ]);
    }

    /**
     * POST /api/v1/seller/activate-free-plan/{planId}
     * Activates a free plan without payment gateway
     */
    public function activateFreePlan($planId)
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $db = \Config\Database::connect();

        $plan = $db->table('subscription_plans')
            ->where(['id' => $planId, 'is_active' => 1, 'user_type' => 'seller'])
            ->get()->getRowArray();
        if (!$plan) {
            return $this->respond(['success' => false, 'message' => 'Plan not found or inactive'], 404);
        }

        // Verify plan is actually free
        $chargeModel = new \App\Models\PlatformChargeModel();
        $activeCharges = $chargeModel->getActiveCharges();
        $totalCharges = 0;
        foreach ($activeCharges as $charge) {
            $amt = $charge['charge_type'] === 'percentage'
                ? ($plan['price'] * $charge['charge_value']) / 100
                : (float) $charge['charge_value'];
            $totalCharges += $amt;
        }

        $total = max(0, (float) $plan['price'] + $totalCharges);
        if ($total > 0) {
            return $this->respond(['success' => false, 'message' => 'This plan requires payment'], 400);
        }

        // Activate the subscription
        $now = date('Y-m-d H:i:s');
        $expiryDate = $plan['duration_hours'] > 0
            ? date('Y-m-d H:i:s', time() + (int) round((float) $plan['duration_hours'] * 3600))
            : '2099-12-31 23:59:59';

        $inserted = $db->table('user_subscriptions')->insert([
            'user_id'          => $userId,
            'plan_id'          => $plan['id'],
            'coupon_id'        => null,
            'starts_at'        => $now,
            'expires_at'       => $expiryDate,
            'usage_count'      => 0,
            'is_active'        => 1,
            'payment_status'   => 'paid',
            'amount_paid'      => 0,
            'referral_discount_applied' => 0,
            'merchant_transaction_id'   => null,
            'created_at'       => $now,
            'updated_at'       => $now,
        ]);
        if (!$inserted) {
            return $this->respond(['success' => false, 'message' => 'Failed to activate subscription'], 500);
        }

        return $this->respond(['success' => true, 'message' => 'Plan activated successfully']);
    }

    /**
     * POST /api/v1/seller/apply-coupon
     */
    //Namrata 14th Sep-Bug203 Start
    /*
    public function applyCoupon()
    {
        $jwtUser = $this->request->jwt_user;
        $data = $this->request->getJSON(true);
        $db = \Config\Database::connect();

        $code = strtoupper(trim($data['code'] ?? ''));
        $planId = (int) ($data['plan_id'] ?? 0);

        if (!$code)
            return $this->respond(['success' => false, 'message' => 'Coupon code is required'], 400);

        $plan = $db->table('subscription_plans')->where('id', $planId)->get()->getRowArray();
        if (!$plan)
            return $this->respond(['success' => false, 'message' => 'Plan not found'], 404);

        $coupon = $db->table('coupons')->where(['code' => $code, 'is_active' => 1])->get()->getRowArray();
        if (!$coupon)
            return $this->respond(['success' => false, 'message' => 'Invalid or expired coupon code.']);

        $cpnExpiresAt = $coupon['valid_until'] ?? $coupon['expires_at'] ?? null;
        if ($cpnExpiresAt && strtotime($cpnExpiresAt) < time())
            return $this->respond(['success' => false, 'message' => 'Coupon has expired.']);

        // Per-user usage limit: check how many times THIS user has used this coupon
        if ($coupon['usage_limit'] !== null && (int)$coupon['usage_limit'] > 0) {
            $userId = $jwtUser['user_id'];
            $userUsedCount = $db->table('coupon_usage')
                ->where('coupon_id', $coupon['id'])
                ->where('user_id', $userId)
                ->countAllResults();
            if ($userUsedCount >= (int)$coupon['usage_limit'])
                return $this->respond(['success' => false, 'message' => 'You have already used this coupon the maximum number of times.']);
        }

        $cpnMinPurchase = (float) ($coupon['min_order_amount'] ?? $coupon['min_purchase'] ?? 0);
        if ((float) $plan['price'] < $cpnMinPurchase)
            return $this->respond(['success' => false, 'message' => 'Minimum purchase for this coupon is ₹' . $cpnMinPurchase]);

        $discountValue = 0;
        if ($coupon['discount_type'] === 'percentage') {
            $discountValue = ($plan['price'] * $coupon['discount_value']) / 100;
            if ($coupon['max_discount'] && $discountValue > $coupon['max_discount'])
                $discountValue = $coupon['max_discount'];
        } else {
            $discountValue = (float) $coupon['discount_value'];
        }

        return $this->respond([
            'success' => true,
            'message' => 'Coupon applied successfully!',
            'data' => ['discount' => round($discountValue, 2)],
        ]);
    }
   */
   public function applyCoupon()
    {
        $jwtUser = $this->request->jwt_user;
        $data = $this->request->getJSON(true);
        $db = \Config\Database::connect();

        $code = strtoupper(trim($data['code'] ?? ''));
        $planId = (int) ($data['plan_id'] ?? 0);

        if (!$code)
            return $this->respond(['success' => false, 'message' => getAppMessage('coupon_code_is_required', 'Coupon code is required')], 400);

        $plan = $db->table('subscription_plans')->where('id', $planId)->get()->getRowArray();
        if (!$plan)
            return $this->respond(['success' => false, 'message' => getAppMessage('plan_not_found', 'Plan not found')], 404);

        $coupon = $db->table('coupons')->where(['code' => $code, 'is_active' => 1])->get()->getRowArray();
        if (!$coupon)
            return $this->respond(['success' => false, 'message' => getAppMessage('invalid_or_expired_coupon_code', 'Invalid or expired coupon code.')]);

        $cpnExpiresAt = $coupon['valid_until'] ?? $coupon['expires_at'] ?? null;
        if ($cpnExpiresAt && strtotime($cpnExpiresAt) < time())
            return $this->respond(['success' => false, 'message' => getAppMessage('coupon_has_expired', 'Coupon has expired.')]);

        // Per-user usage limit: check how many times THIS user has used this coupon
        if ($coupon['usage_limit'] !== null && (int)$coupon['usage_limit'] > 0) {
            $userId = $jwtUser['user_id'];
            $userUsedCount = $db->table('coupon_usage')
                ->where('coupon_id', $coupon['id'])
                ->where('user_id', $userId)
                ->countAllResults();
            if ($userUsedCount >= (int)$coupon['usage_limit'])
                return $this->respond(['success' => false, 'message' => getAppMessage('you_have_already_used_this_coupon_the_maximum_number_of_time', 'You have already used this coupon the maximum number of times.')]);
        }

        $cpnMinPurchase = (float) ($coupon['min_order_amount'] ?? $coupon['min_purchase'] ?? 0);
        if ((float) $plan['price'] < $cpnMinPurchase)
            return $this->respond(['success' => false, 'message' => getAppMessage('minimum_purchase_for_this_coupon_is', 'Minimum purchase for this coupon is ₹') . $cpnMinPurchase]);

        $discountValue = 0;
        if ($coupon['discount_type'] === 'percentage') {
            $discountValue = ($plan['price'] * $coupon['discount_value']) / 100;
            if ($coupon['max_discount'] && $discountValue > $coupon['max_discount'])
                $discountValue = $coupon['max_discount'];
        } else {
            $discountValue = (float) $coupon['discount_value'];
        }
        $discountValue = round($discountValue, 2);

        // ── Referral + Coupon combined validation ────────────────────────────
        $useReferral = isset($data['use_referral']) ? (bool) $data['use_referral'] : true;
        $refDiscount = 0.0;
        if ($useReferral) {
            $user = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
            $referralBalance = (float) ($user['referral_balance'] ?? 0);
            $expiry = $user['referral_expires_at'] ?? null;
            if ($expiry && $expiry !== '0000-00-00 00:00:00' && strtotime($expiry) <= time()) {
                $referralBalance = 0.0;
            }
            if ($referralBalance > 0 && (!$expiry || $expiry === '' || $expiry === '0000-00-00 00:00:00' || strtotime($expiry) > time())) {
                $settingsRows = $db->table('system_settings')
                    ->whereIn('setting_key', ['referral_max_discount_percent', 'referral_min_purchase'])
                    ->get()->getResultArray();
                $cfg = [];
                foreach ($settingsRows as $s) $cfg[$s['setting_key']] = $s['setting_value'];
                $maxPercent  = (float) ((isset($cfg['referral_max_discount_percent']) && $cfg['referral_max_discount_percent'] !== '') ? $cfg['referral_max_discount_percent'] : 50);
                $minPurchase = (float) ((isset($cfg['referral_min_purchase'])         && $cfg['referral_min_purchase']         !== '') ? $cfg['referral_min_purchase']         : 0);
                $basePrice   = (float) $plan['price'];
                if ($basePrice >= $minPurchase) {
                    $rawRef      = round($referralBalance * $maxPercent / 100, 2);
                    $refDiscount = min($rawRef, $basePrice);
                }
            }
        }

        $basePrice = (float) $plan['price'];
        $remainingPayable = max(0.0, $basePrice - $refDiscount);

        // If referral alone covers full price, coupon cannot be applied
        if ($refDiscount >= $basePrice && $basePrice > 0) {
            return $this->respond([
                'success' => false,
                'message' => getAppMessage('coupon_code_cannot_be_applied_when_referral_discount_covers', 'Coupon code cannot be applied when referral discount covers the full plan price.')
            ], 400);
        }

        // If coupon discount value exceeds remaining payable amount after referral, coupon cannot be applied
        if ($discountValue > $remainingPayable) {
            return $this->respond([
                'success' => false,
                'message' => getAppMessage('coupon_discount_exceeds_remaining_amount', 'Coupon code cannot be applied because the coupon discount exceeds the remaining plan price after referral credit.')
            ], 400);
        }

        return $this->respond([
            'success' => true,
            'message' => getAppMessage('coupon_applied_successfully', 'Coupon applied successfully!'),
            'data'    => ['discount' => round($discountValue, 2)],
        ]);
    }
    //Namrata 14th Sep-Bug203 End
    /**
     * POST /api/v1/seller/initiate-payment
     */

    //Namrata 14th Sep-Bug203 Start
    /*
    public function initiatePayment()
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $data = $this->request->getJSON(true);
        $db = \Config\Database::connect();

        $planId = (int) ($data['plan_id'] ?? 0);
        $couponCode = strtoupper(trim($data['coupon_code'] ?? ''));
        $callbackUrl = trim($data['callback_url'] ?? '');
        $useReferral = isset($data['use_referral']) ? (bool) $data['use_referral'] : true;

        $plan = $db->table('subscription_plans')
            ->where(['id' => $planId, 'is_active' => 1, 'user_type' => 'seller'])
            ->get()->getRowArray();
        if (!$plan)
            return $this->respond(['success' => false, 'message' => 'Invalid or inactive plan.'], 404);

        // Role validation: check if user can purchase this plan based on their role
        $currentUser = $db->table('users')->where('id', $userId)->get()->getRowArray();
        $userRole = $currentUser['role'] ?? '';
        $userType = $currentUser['user_type'] ?? '';
        $isGlobalAdmin = in_array($userRole, ['admin', 'super_admin', 'superadmin']) || in_array($userType, ['admin', 'super_admin', 'superadmin']);

        // 1. Account global block check
        if (!empty($currentUser['is_blocked'])) {
            return $this->respond(['success' => false, 'message' => 'Your account is blocked. Please contact support.'], 403);
        }

        // 2. Check if seller role is explicitly blocked by superadmin
        if (!empty($currentUser['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role is blocked by superadmin. You cannot purchase a seller subscription plan.'], 403);
        }

        // 3. User role/type check (unblocked admins/superadmins are exempt from user_type restriction)
        if (!$isGlobalAdmin) {
            if ($userRole !== 'seller' && $userType !== 'seller' && $userType !== 'both') {
                return $this->respond(['success' => false, 'message' => 'Seller subscription plan requires seller role. Please enable seller role to purchase this plan.'], 403);
            }
        }

        $basePrice = (float) $plan['price'];
        $chargeModel = new \App\Models\PlatformChargeModel();
        $activeCharges = $chargeModel->getActiveCharges();
        $totalCharges = 0;
        foreach ($activeCharges as $charge) {
            $totalCharges += $charge['charge_type'] === 'percentage'
                ? ($basePrice * $charge['charge_value']) / 100
                : (float) $charge['charge_value'];
        }

        $discount = 0;
        $couponId = null;
        if ($couponCode) {
            $coupon = $db->table('coupons')->where(['code' => $couponCode, 'is_active' => 1])->get()->getRowArray();
            $cpnMinPurchase = (float) ($coupon['min_order_amount'] ?? $coupon['min_purchase'] ?? 0);
            $cpnExpiresAt = $coupon['valid_until'] ?? $coupon['expires_at'] ?? null;
            if (
                $coupon && $basePrice >= $cpnMinPurchase
                && (!$cpnExpiresAt || strtotime($cpnExpiresAt) >= time())
            ) {
                // Per-user usage limit check
                $cpnUserUsed = 0;
                if ($coupon['usage_limit'] !== null && (int)$coupon['usage_limit'] > 0) {
                    $cpnUserUsed = $db->table('coupon_usage')
                        ->where('coupon_id', $coupon['id'])
                        ->where('user_id', $userId)
                        ->countAllResults();
                }
                if ($coupon['usage_limit'] === null || (int)$coupon['usage_limit'] <= 0 || $cpnUserUsed < (int)$coupon['usage_limit']) {
                    if ($coupon['discount_type'] === 'percentage') {
                        $discount = ($basePrice * $coupon['discount_value']) / 100;
                        if ($coupon['max_discount'] && $discount > $coupon['max_discount'])
                            $discount = $coupon['max_discount'];
                    } else {
                        $discount = (float) $coupon['discount_value'];
                    }
                    $couponId = $coupon['id'];
                }
            }
        }

        $finalAmount = ($basePrice + $totalCharges) - $discount;

        // Referral discount (only if user chose to apply it)
        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        $referralDiscountApplied = 0;
        if ($useReferral) {
            $referralBalance = (float) ($user['referral_balance'] ?? 0);
            $expiry = $user['referral_expires_at'] ?? null;
            if ($expiry && $expiry !== '0000-00-00 00:00:00' && strtotime($expiry) <= time()) {
                $referralBalance = 0.0;
            }

            if ($referralBalance > 0) {
                if (!$expiry || $expiry === '' || $expiry === '0000-00-00 00:00:00' || strtotime($expiry) > time()) {
                    $settingsRows = $db->table('system_settings')
                        ->whereIn('setting_key', ['referral_max_discount_percent', 'referral_min_purchase'])
                        ->get()->getResultArray();
                    $cfg = [];
                    foreach ($settingsRows as $s)
                        $cfg[$s['setting_key']] = $s['setting_value'];

                    $maxPercent = (float) ((isset($cfg['referral_max_discount_percent']) && $cfg['referral_max_discount_percent'] !== '') ? $cfg['referral_max_discount_percent'] : 50);
                    $minPurchase = (float) ((isset($cfg['referral_min_purchase']) && $cfg['referral_min_purchase'] !== '') ? $cfg['referral_min_purchase'] : 0);

                    if ($basePrice >= $minPurchase) {
                        // Referral Credit = (Rewards Earned * Max Discount Usage (%)) / 100
                        $rawDiscount = round($referralBalance * $maxPercent / 100, 2);
                        $referralDiscountApplied = min($rawDiscount, $basePrice);
                        $finalAmount -= $referralDiscountApplied;
                    }
                }
            }
        }

        $finalAmount = max(1, $finalAmount);
        $amountInPaise = (int) ($finalAmount * 100);
        $merchantOrderId = 'SUB-SLR-' . $userId . '-' . time();

        $redirectUrl = $callbackUrl
            ? str_replace('{id}', $merchantOrderId, $callbackUrl)
            : base_url("seller/payment-callback?id={$merchantOrderId}");



        $payload = [
            'merchantOrderId' => $merchantOrderId,
            'amount' => $amountInPaise,
            'paymentFlow' => [
                'type' => 'PG_CHECKOUT',
                'merchantUrls' => ['redirectUrl' => $redirectUrl],
            ],
        ];

        // Stacking Logic for pending record prediction
        $latestActive = $db->table('user_subscriptions us')
            ->join('subscription_plans sp', 'sp.id = us.plan_id')
            ->where('us.user_id', $userId)
            ->where('us.is_active', 1)
            ->where('sp.user_type', 'seller')
            ->where('us.expires_at >', date('Y-m-d H:i:s'))
            ->orderBy('us.expires_at', 'DESC')
            ->get()->getRowArray();

        $durationHours = (float) $plan['duration_hours'];
        $startsAt = $latestActive ? $latestActive['expires_at'] : date('Y-m-d H:i:s');
        $baseTime = $latestActive ? strtotime($latestActive['expires_at']) : time();
        $expiresAt = $durationHours > 0
            ? date('Y-m-d H:i:s', $baseTime + (int) round($durationHours * 3600))
            : '2099-12-31 23:59:59';

        $db->table('user_subscriptions')->insert([
            'user_id' => $userId,
            'plan_id' => $planId,
            'coupon_id' => $couponId,
            'starts_at' => $startsAt,
            'expires_at' => $expiresAt,
            'usage_count' => 0,
            'is_active' => 0,
            'payment_status' => 'pending',
            'amount_paid' => $finalAmount,
            'referral_discount_applied' => $referralDiscountApplied,
            'merchant_transaction_id' => $merchantOrderId,
            'created_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        $phonepe = new \App\Libraries\PhonePe();
        $response = $phonepe->createPayment($payload);

        if (isset($response['redirectUrl'])) {
            return $this->respond([
                'success' => true,
                'data' => [
                    'redirect_url' => $response['redirectUrl'],
                    'merchant_order_id' => $merchantOrderId,
                ],
            ]);
        }

        return $this->respond(['success' => false, 'message' => 'Failed to initiate payment. Please try again.']);
    }*/
    public function initiatePayment()
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $data = $this->request->getJSON(true);
        $db = \Config\Database::connect();

        $planId = (int) ($data['plan_id'] ?? 0);
        $couponCode = strtoupper(trim($data['coupon_code'] ?? ''));
        $callbackUrl = trim($data['callback_url'] ?? '');
        $useReferral = isset($data['use_referral']) ? (bool) $data['use_referral'] : true;

        $plan = $db->table('subscription_plans')
            ->where(['id' => $planId, 'is_active' => 1, 'user_type' => 'seller'])
            ->get()->getRowArray();
        if (!$plan)
            return $this->respond(['success' => false, 'message' => getAppMessage('invalid_or_inactive_plan', 'Invalid or inactive plan.')], 404);

        // Role validation: check if user can purchase this plan based on their role
        $currentUser = $db->table('users')->where('id', $userId)->get()->getRowArray();
        $userRole = $currentUser['role'] ?? '';
        $userType = $currentUser['user_type'] ?? '';
        $isGlobalAdmin = in_array($userRole, ['admin', 'super_admin', 'superadmin']) || in_array($userType, ['admin', 'super_admin', 'superadmin']);

        // 1. Account global block check
        if (!empty($currentUser['is_blocked'])) {
            return $this->respond(['success' => false, 'message' => getAppMessage('your_account_is_blocked_please_contact_support', 'Your account is blocked. Please contact support.')], 403);
        }
        

        // 2. Check if seller role is explicitly blocked by superadmin
        if (!empty($currentUser['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => getAppMessage('your_seller_role_is_blocked_by_superadmin_you_cannot_purchas', 'Your seller role is blocked by superadmin. You cannot purchase a seller subscription plan.')], 403);
        }

        // 3. User role/type check (unblocked admins/superadmins are exempt from user_type restriction)
        if (!$isGlobalAdmin) {
            if ($userRole !== 'seller' && $userType !== 'seller' && $userType !== 'both') {
                return $this->respond(['success' => false, 'message' => getAppMessage('seller_subscription_plan_requires_seller_role_please_enable', 'Seller subscription plan requires seller role. Please enable seller role to purchase this plan.')], 403);
            }
        }

        $basePrice = (float) $plan['price'];
        $chargeModel = new \App\Models\PlatformChargeModel();
        $activeCharges = $chargeModel->getActiveCharges();
        $totalCharges = 0;
        foreach ($activeCharges as $charge) {
            $totalCharges += $charge['charge_type'] === 'percentage'
                ? ($basePrice * $charge['charge_value']) / 100
                : (float) $charge['charge_value'];
        }

        $discount = 0;
        $couponId = null;
        if ($couponCode) {
            $coupon = $db->table('coupons')->where(['code' => $couponCode, 'is_active' => 1])->get()->getRowArray();
            $cpnMinPurchase = (float) ($coupon['min_order_amount'] ?? $coupon['min_purchase'] ?? 0);
            $cpnExpiresAt = $coupon['valid_until'] ?? $coupon['expires_at'] ?? null;
            if (
                $coupon && $basePrice >= $cpnMinPurchase
                && (!$cpnExpiresAt || strtotime($cpnExpiresAt) >= time())
            ) {
                // Per-user usage limit check
                $cpnUserUsed = 0;
                if ($coupon['usage_limit'] !== null && (int)$coupon['usage_limit'] > 0) {
                    $cpnUserUsed = $db->table('coupon_usage')
                        ->where('coupon_id', $coupon['id'])
                        ->where('user_id', $userId)
                        ->countAllResults();
                }
                if ($coupon['usage_limit'] === null || (int)$coupon['usage_limit'] <= 0 || $cpnUserUsed < (int)$coupon['usage_limit']) {
                    if ($coupon['discount_type'] === 'percentage') {
                        $discount = ($basePrice * $coupon['discount_value']) / 100;
                        if ($coupon['max_discount'] && $discount > $coupon['max_discount'])
                            $discount = $coupon['max_discount'];
                    } else {
                        $discount = (float) $coupon['discount_value'];
                    }
                    $couponId = $coupon['id'];
                }
            }
        }


        // Referral discount (only if user chose to apply it)
        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        $referralDiscountApplied = 0;
        if ($useReferral) {
            $referralBalance = (float) ($user['referral_balance'] ?? 0);
            $expiry = $user['referral_expires_at'] ?? null;
            if ($expiry && $expiry !== '0000-00-00 00:00:00' && strtotime($expiry) <= time()) {
                $referralBalance = 0.0;
            }

            if ($referralBalance > 0) {
                if (!$expiry || $expiry === '' || $expiry === '0000-00-00 00:00:00' || strtotime($expiry) > time()) {
                    $settingsRows = $db->table('system_settings')
                        ->whereIn('setting_key', ['referral_max_discount_percent', 'referral_min_purchase'])
                        ->get()->getResultArray();
                    $cfg = [];
                    foreach ($settingsRows as $s)
                        $cfg[$s['setting_key']] = $s['setting_value'];

                    $maxPercent = (float) ((isset($cfg['referral_max_discount_percent']) && $cfg['referral_max_discount_percent'] !== '') ? $cfg['referral_max_discount_percent'] : 50);
                    $minPurchase = (float) ((isset($cfg['referral_min_purchase']) && $cfg['referral_min_purchase'] !== '') ? $cfg['referral_min_purchase'] : 0);

                    if ($basePrice >= $minPurchase) {
                        // Referral Credit = (Rewards Earned * Max Discount Usage (%)) / 100
                        $rawDiscount = round($referralBalance * $maxPercent / 100, 2);
                        $referralDiscountApplied = min($rawDiscount, $basePrice);
                    }
                }
            }
        }

        // When referral fully covers the plan base price, coupon is not applicable.
        // When referral is partial, both referral + coupon discounts stack.
        if ($referralDiscountApplied >= $basePrice && $basePrice > 0) {
            $discount = 0;
            $couponId = null;
        } else {
            $discount = min($discount, max(0.0, $basePrice - $referralDiscountApplied));
        }

        $finalAmount = ($basePrice + $totalCharges) - $discount - $referralDiscountApplied;

        $finalAmount = max(1, $finalAmount);
        $amountInPaise = (int) ($finalAmount * 100);
        $merchantOrderId = 'SUB-SLR-' . $userId . '-' . time();

        $redirectUrl = $callbackUrl
            ? str_replace('{id}', $merchantOrderId, $callbackUrl)
            : base_url("seller/payment-callback?id={$merchantOrderId}");



        $payload = [
            'merchantOrderId' => $merchantOrderId,
            'amount' => $amountInPaise,
            'paymentFlow' => [
                'type' => 'PG_CHECKOUT',
                'merchantUrls' => ['redirectUrl' => $redirectUrl],
            ],
        ];

        // Stacking Logic for pending record prediction
        $latestActive = $db->table('user_subscriptions us')
            ->join('subscription_plans sp', 'sp.id = us.plan_id')
            ->where('us.user_id', $userId)
            ->where('us.is_active', 1)
            ->where('sp.user_type', 'seller')
            ->where('us.expires_at >', date('Y-m-d H:i:s'))
            ->orderBy('us.expires_at', 'DESC')
            ->get()->getRowArray();

        $durationHours = (float) $plan['duration_hours'];
        $startsAt = $latestActive ? $latestActive['expires_at'] : date('Y-m-d H:i:s');
        $baseTime = $latestActive ? strtotime($latestActive['expires_at']) : time();
        $expiresAt = $durationHours > 0
            ? date('Y-m-d H:i:s', $baseTime + (int) round($durationHours * 3600))
            : '2099-12-31 23:59:59';

        $db->table('user_subscriptions')->insert([
            'user_id' => $userId,
            'plan_id' => $planId,
            'coupon_id' => $couponId,
            'starts_at' => $startsAt,
            'expires_at' => $expiresAt,
            'usage_count' => 0,
            'is_active' => 0,
            'payment_status' => 'pending',
            'amount_paid' => $finalAmount,
            'referral_discount_applied' => $referralDiscountApplied,
            'merchant_transaction_id' => $merchantOrderId,
            'created_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s'),
            'coupon_discount_applied' => $discount//Namrata 14th Sep-Bug208
        ]);

        $phonepe = new \App\Libraries\PhonePe();
        $response = $phonepe->createPayment($payload);

        if (isset($response['redirectUrl'])) {
            return $this->respond([
                'success' => true,
                'data' => [
                    'redirect_url' => $response['redirectUrl'],
                    'merchant_order_id' => $merchantOrderId,
                ],
            ]);
        }

        return $this->respond(['success' => false, 'message' => getAppMessage('failed_to_initiate_payment_please_try_again', 'Failed to initiate payment. Please try again.')]);
    }
    //Namrata 14th Sep-Bug203 End

    /**
     * GET /api/v1/seller/verify-payment?id={merchantOrderId}
     * Reuses the same PhonePe status check + subscription activation logic.
     */
    public function verifyPayment()
    {
        $merchantOrderId = $this->request->getGet('id');
        $db = \Config\Database::connect();

        log_message('error', 'verifyPayment called with merchantOrderId: ' . $merchantOrderId);

        if (!$merchantOrderId)
            return $this->respond(['status' => 'error', 'message' => 'No transaction ID provided'], 400);

        $dbSub = $db->table('user_subscriptions')
            ->where('merchant_transaction_id', $merchantOrderId)
            ->get()->getRowArray();

        if (!$dbSub) {
            log_message('error', 'Transaction not found for merchantOrderId: ' . $merchantOrderId);
            return $this->respond(['status' => 'error', 'message' => 'Transaction not found'], 404);
        }

        log_message('error', 'Found subscription record: ' . json_encode($dbSub));

        if ($dbSub['is_active'] == 1 && $dbSub['payment_status'] === 'paid') {
            log_message('error', 'Subscription already active for merchantOrderId: ' . $merchantOrderId);
            return $this->respond(['status' => 'success', 'message' => 'Subscription is already active']);
        }

        $phonepe = new \App\Libraries\PhonePe();
        $status = $phonepe->getOrderStatus($merchantOrderId);
        $state = $status['state'] ?? ($status['data']['state'] ?? 'PENDING');

        log_message('error', 'PhonePe status for ' . $merchantOrderId . ': ' . $state);

        if ($state === 'COMPLETED') {
            if ($dbSub['is_active'] == 0) {
                $plan = $db->table('subscription_plans')->where('id', $dbSub['plan_id'])->get()->getRowArray();

                log_message('error', 'Activating subscription for user_id: ' . $dbSub['user_id'] . ', plan: ' . $plan['name']);

                // Stacking Logic: Find the latest expiry among active seller plans
                $latestActive = $db->table('user_subscriptions us')
                    ->join('subscription_plans sp', 'sp.id = us.plan_id')
                    ->where('us.user_id', $dbSub['user_id'])
                    ->where('us.is_active', 1)
                    ->where('sp.user_type', 'seller')
                    ->where('us.expires_at >', date('Y-m-d H:i:s'))
                    ->orderBy('us.expires_at', 'DESC')
                    ->get()->getRowArray();

                $durationHours = (float) $plan['duration_hours'];
                $startsAt = $latestActive ? $latestActive['expires_at'] : date('Y-m-d H:i:s');
                $baseTime = $latestActive ? strtotime($latestActive['expires_at']) : time();
                $expiresAt = $durationHours > 0
                    ? date('Y-m-d H:i:s', $baseTime + (int) round($durationHours * 3600))
                    : '2099-12-31 23:59:59';

                log_message('error', 'Subscription details - starts_at: ' . $startsAt . ', expires_at: ' . $expiresAt . ', duration_hours: ' . $durationHours);

                $db->table('user_subscriptions')->where('id', $dbSub['id'])->update([
                    'is_active' => 1,
                    'payment_status' => 'paid',
                    'starts_at' => $startsAt,
                    'expires_at' => $expiresAt,
                    'updated_at' => date('Y-m-d H:i:s'),
                ]);
                $this->recalibrateUserSubscriptions($dbSub['user_id'], 'seller');
                $db->table('users')->where('id', $dbSub['user_id'])->update([
                    'subscription_tier' => $plan['name'],
                    'subscription_expires_at' => $expiresAt,
                    'updated_at' => date('Y-m-d H:i:s'),
                ]);

                if (!empty($dbSub['coupon_id'])) {
                    $cId = (int)$dbSub['coupon_id'];
                    $db->table('coupon_usage')->insert([
                        'coupon_id' => $cId,
                        'user_id'   => $dbSub['user_id'],
                        'used_at'   => date('Y-m-d H:i:s')
                    ]);
                    $db->query("UPDATE coupons SET used_count = used_count + 1 WHERE id = ?", [$cId]);
                }

                log_message('error', 'Subscription activated successfully for user_id: ' . $dbSub['user_id']);
                $db->table('transactions')->insert([
                    'user_id' => $dbSub['user_id'],
                    'type' => 'subscription',
                    'amount' => $dbSub['amount_paid'],
                    'description' => 'Seller Subscription: ' . $plan['name'],
                    'payment_method' => 'online',
                    'payment_status' => 'completed',
                    'transaction_id' => $merchantOrderId,
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
                // Deduct used referral balance
                if ((float) $dbSub['referral_discount_applied'] > 0) {
                    $user = $db->table('users')->where('id', $dbSub['user_id'])->get()->getRowArray();
                    $newBalance = max(0, (float) $user['referral_balance'] - (float) $dbSub['referral_discount_applied']);
                    $db->table('users')->where('id', $dbSub['user_id'])->update([
                        'referral_balance' => $newBalance,
                        'updated_at' => date('Y-m-d H:i:s'),
                    ]);
                }

                // Credit referrer if this buyer was referred and hasn't triggered the reward yet
                $buyer = $db->table('users')->select('referred_by, has_used_referral')->where('id', $dbSub['user_id'])->get()->getRowArray();
                if (!empty($buyer['referred_by']) && (int) $buyer['has_used_referral'] === 0) {
                    $referrer = $db->table('users')->where('referral_code', $buyer['referred_by'])->get()->getRowArray();
                    if ($referrer) {
                        $settings = $db->table('system_settings')
                            ->whereIn('setting_key', ['referral_referrer_reward', 'referral_reward_amount', 'referral_expiry_days', 'referral_enabled', 'referral_min_purchase'])
                            ->get()->getResultArray();
                        $cfg = [];
                        foreach ($settings as $s)
                            $cfg[$s['setting_key']] = $s['setting_value'];

                        $minPurchase = (float) ((isset($cfg['referral_min_purchase']) && $cfg['referral_min_purchase'] !== '') ? $cfg['referral_min_purchase'] : 0);

                        if (($cfg['referral_enabled'] ?? '1') === '1' && (float) $plan['price'] >= $minPurchase) {
                            $rewardAmount = (float) (
                                (isset($cfg['referral_referrer_reward']) && $cfg['referral_referrer_reward'] !== '')
                                ? $cfg['referral_referrer_reward']
                                : (isset($cfg['referral_reward_amount']) && $cfg['referral_reward_amount'] !== '' ? $cfg['referral_reward_amount'] : 50)
                            );
                            $expiryDays = (float) ((isset($cfg['referral_expiry_days']) && $cfg['referral_expiry_days'] !== '') ? $cfg['referral_expiry_days'] : 30);
                            $currentBalance = (float) ($referrer['referral_balance'] ?? 0);
                            $currentExpiry = $referrer['referral_expires_at'] ?? null;
                            if ($currentExpiry && $currentExpiry !== '0000-00-00 00:00:00' && strtotime($currentExpiry) <= time()) {
                                $currentBalance = 0.0;
                            }
                            $newBalance = $currentBalance + $rewardAmount;
                            $expiresAt = date('Y-m-d H:i:s', time() + (int) ($expiryDays * 86400));

                            $db->table('users')->where('id', $referrer['id'])->update([
                                'referral_balance' => $newBalance,
                                'referral_expires_at' => $expiresAt,
                                'updated_at' => date('Y-m-d H:i:s'),
                            ]);
                            // Mark buyer's referral as processed so referrer isn't credited again for this friend
                            $db->table('users')->where('id', $dbSub['user_id'])->update([
                                'has_used_referral' => 1,
                                'updated_at' => date('Y-m-d H:i:s'),
                            ]);

                            log_message('info', 'Referrer credited: User ID ' . $referrer['id'] . ' received ' . $rewardAmount . ' for buyer ' . $dbSub['user_id']);
                        } else {
                            log_message('info', 'Referrer not credited: Referral enabled=' . ($cfg['referral_enabled'] ?? '1') . ', Plan price=' . $plan['price'] . ', Min purchase=' . $minPurchase);
                        }
                    } else {
                        log_message('error', 'Referrer not found for referral code: ' . $buyer['referred_by']);
                    }
                }
            }
            return $this->respond(['status' => 'success', 'message' => 'Payment successful! Subscription activated.']);
        }

        if ($state === 'FAILED' || $state === 'CANCELLED') {
            $db->table('user_subscriptions')->where('id', $dbSub['id'])->update([
                'payment_status' => 'failed',
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
            return $this->respond(['status' => 'failed', 'message' => 'Payment failed or was cancelled.']);
        }

        return $this->respond(['status' => 'pending', 'message' => 'Payment is being processed…']);
    }

    /**
     * Common pricing validation for uploads and edits
     */
    private function validatePricing(array $data)
    {
        helper('price_calculator');

        $originalPrice = (float) ($data['original_price'] ?? 0);
        $usedTimes = (int) ($data['used_times'] ?? 0);
        $ltId = $data['listing_type_category'] ?? null;
        $cId = $data['category_id'] ?? null;
        $scId = $data['sub_category_id'] ?? null;

        // Validate original price doesn't exceed configured maximum
        $maxOriginalPrice = (float) getSystemSetting('max_original_price', 1000000000); // default 100 Crore
        $maxOriginalPrice = min($maxOriginalPrice, 1000000000); // enforce absolute ceiling at 100 Crore
        if ($originalPrice > $maxOriginalPrice) {
            return [
                'success' => false,
                'message' => 'Original price cannot exceed ₹' . number_format($maxOriginalPrice, 2) . ' (platform limit).',
            ];
        }

        if ($data['listing_type'] === 'sell') {
            $price = (float) ($data['price'] ?? 0);
            if (!validateSalePriceWithRules($originalPrice, $price, $usedTimes, $ltId, $cId, $scId)) {
                return ['success' => false, 'message' => 'Selling price exceeds the maximum allowed threshold.'];
            }
        } elseif ($data['listing_type'] === 'rent') {
            $deposit = (float) ($data['rental_deposit'] ?? 0);
            $rentalCost = (float) ($data['rental_cost'] ?? 0);

            if (!validateDepositWithRules($originalPrice, $deposit, $usedTimes, $ltId, $cId, $scId)) {
                return ['success' => false, 'message' => 'Rental deposit exceeds the maximum allowed threshold.'];
            }
            // if (!validateRentalCostWithRules($deposit, $rentalCost, $usedTimes, $ltId, $cId, $scId)) {
            //     return ['success' => false, 'message' => 'Daily rental cost exceeds the maximum allowed daily cap.'];
            // }
        }

        return ['success' => true];
    }

    // Gemini-B6_2026-12-20 START
    /**
     * Validate required attributes and logical numeric bounds (min_value / max_value)
     * across both required and optional product specifications.
     */
    private function validateProductSpecifications($db, $specArray, string $categoryName, string $subCategoryName, string $listingTypeCatName): ?array
    {
        $requiredAttributes = $this->getRequiredAttributes($db, $categoryName, $subCategoryName, $listingTypeCatName);

        if (!empty($requiredAttributes)) {
            if (!is_array($specArray) || empty($specArray)) {
                return [
                    'success' => false,
                    'message' => 'Validation failed',
                    'errors' => ['specifications' => 'Required attributes are missing: ' . implode(', ', $requiredAttributes)],
                ];
            }

            $missingAttributes = [];
            foreach ($requiredAttributes as $attrName) {
                if (!isset($specArray[$attrName]) || trim((string) $specArray[$attrName]) === '') {
                    $missingAttributes[] = $attrName;
                }
            }

            if (!empty($missingAttributes)) {
                return [
                    'success' => false,
                    'message' => 'Validation failed',
                    'errors' => ['specifications' => 'Required attributes are missing: ' . implode(', ', $missingAttributes)],
                ];
            }
        }

        if (!is_array($specArray) || empty($specArray) || !$db->tableExists('attributes')) {
            return null;
        }

        $allAttrs = $db->table('attributes')->get()->getResultArray();
        $attrsByName = [];
        foreach ($allAttrs as $a) {
            $key = strtolower(trim((string) ($a['name'] ?? '')));
            if ($key !== '') {
                $attrsByName[$key] = $a;
            }
        }

        $numericErrors = [];
        foreach ($specArray as $specName => $specVal) {
            $rawVal = trim((string) $specVal);
            if ($rawVal === '') {
                continue;
            }
            $meta = $attrsByName[strtolower(trim((string) $specName))] ?? null;
            if (!$meta) {
                continue;
            }
            $attrType = strtolower(trim((string) ($meta['type'] ?? '')));
            if (!in_array($attrType, ['number', 'numeric', 'integer', 'range'], true)) {
                continue;
            }
            if (!is_numeric($rawVal)) {
                $numericErrors[$specName] = "{$specName} must be a valid number.";
                continue;
            }
            $numVal = (float) $rawVal;
            $hasMin = isset($meta['min_value']) && $meta['min_value'] !== null && $meta['min_value'] !== '';
            $hasMax = isset($meta['max_value']) && $meta['max_value'] !== null && $meta['max_value'] !== '';
            $minBound = $hasMin ? (float) $meta['min_value'] : null;
            $maxBound = $hasMax ? (float) $meta['max_value'] : null;

            if ($minBound !== null && $numVal < $minBound) {
                $numericErrors[$specName] = $maxBound !== null
                    ? "{$specName} must be between {$minBound} and {$maxBound}."
                    : "{$specName} must be at least {$minBound}.";
            } elseif ($maxBound !== null && $numVal > $maxBound) {
                $numericErrors[$specName] = $minBound !== null
                    ? "{$specName} must be between {$minBound} and {$maxBound}."
                    : "{$specName} must not exceed {$maxBound}.";
            } elseif ($minBound === null && $numVal <= 0) {
                $numericErrors[$specName] = "{$specName} must be greater than 0.";
            }
        }

        if (!empty($numericErrors)) {
            return [
                'success' => false,
                'message' => implode(' ', array_values($numericErrors)),
                'errors' => $numericErrors,
            ];
        }

        return null;
    }
    // Gemini-B6_2026-12-20 END

    /**
     * Get required attributes for a product based on its category/sub-category
     */
    private function getRequiredAttributes($db, string $categoryName, string $subCategoryName, string $listingTypeCatName): array
    {
        $requiredAttributes = [];

        // First check the new attributes table with entity linking
        if (!empty($subCategoryName)) {
            $subCat = $db->table('sub_categories')
                ->where('name', $subCategoryName)
                ->get()
                ->getRowArray();

            if ($subCat) {
                $subCatId = $subCat['id'];
                // Get attributes linked to this sub-category
                $linkedAttrs = $db->table('attribute_assignments aa')
                    ->join('attributes a', 'a.id = aa.attribute_id')
                    ->where('aa.entity_type', 'sub_category')
                    ->where('aa.entity_id', $subCatId)
                    ->where('a.required', 1)
                    ->get()
                    ->getResultArray();

                foreach ($linkedAttrs as $attr) {
                    $requiredAttributes[] = $attr['name'];
                }
            }
        }

        // If no required attributes found in sub-category, check category
        if (empty($requiredAttributes) && !empty($categoryName)) {
            $cat = $db->table('categories')
                ->where('category_name', $categoryName)
                ->get()
                ->getRowArray();

            if ($cat) {
                $catId = $cat['id'];
                // Get attributes linked to this category
                $linkedAttrs = $db->table('attribute_assignments aa')
                    ->join('attributes a', 'a.id = aa.attribute_id')
                    ->where('aa.entity_type', 'category')
                    ->where('aa.entity_id', $catId)
                    ->where('a.required', 1)
                    ->get()
                    ->getResultArray();

                foreach ($linkedAttrs as $attr) {
                    $requiredAttributes[] = $attr['name'];
                }
            }
        }

        // If no required attributes found in category, check listing type
        if (empty($requiredAttributes) && !empty($listingTypeCatName)) {
            $lt = $db->table('listing_types')
                ->where('type_name', $listingTypeCatName)
                ->get()
                ->getRowArray();

            if ($lt) {
                $ltId = $lt['id'];
                // Get attributes linked to this listing type
                $linkedAttrs = $db->table('attribute_assignments aa')
                    ->join('attributes a', 'a.id = aa.attribute_id')
                    ->where('aa.entity_type', 'listing_type')
                    ->where('aa.entity_id', $ltId)
                    ->where('a.required', 1)
                    ->get()
                    ->getResultArray();

                foreach ($linkedAttrs as $attr) {
                    $requiredAttributes[] = $attr['name'];
                }
            }
        }

        // Also check field_config JSON for backward compatibility
        if (empty($requiredAttributes) && !empty($subCategoryName)) {
            $subCat = $db->table('sub_categories')
                ->where('name', $subCategoryName)
                ->get()
                ->getRowArray();

            if ($subCat && !empty($subCat['field_config'])) {
                $config = json_decode($subCat['field_config'], true);
                if (!empty($config['attributes'])) {
                    foreach ($config['attributes'] as $attr) {
                        if (!empty($attr['required'])) {
                            $requiredAttributes[] = $attr['name'];
                        }
                    }
                }
            }
        }

        if (empty($requiredAttributes) && !empty($categoryName)) {
            $cat = $db->table('categories')
                ->where('category_name', $categoryName)
                ->get()
                ->getRowArray();

            if ($cat && !empty($cat['field_config'])) {
                $config = json_decode($cat['field_config'], true);
                if (!empty($config['attributes'])) {
                    foreach ($config['attributes'] as $attr) {
                        if (!empty($attr['required'])) {
                            $requiredAttributes[] = $attr['name'];
                        }
                    }
                }
            }
        }

        if (empty($requiredAttributes) && !empty($listingTypeCatName)) {
            $lt = $db->table('listing_types')
                ->where('type_name', $listingTypeCatName)
                ->get()
                ->getRowArray();

            if ($lt && !empty($lt['field_config'])) {
                $config = json_decode($lt['field_config'], true);
                if (!empty($config['attributes'])) {
                    foreach ($config['attributes'] as $attr) {
                        if (!empty($attr['required'])) {
                            $requiredAttributes[] = $attr['name'];
                        }
                    }
                }
            }
        }

        return $requiredAttributes;
    }

    /**
     * Helper to validate if a brand (original or seller) is compatible with a given listing type ID or Name
     */
    private function validateBrandListingType($db, string $table, $brandId, $listingTypeId): bool
    {
        if (empty($brandId) || empty($listingTypeId)) {
            return true;
        }

        $brand = $db->table($table)->where('id', $brandId)->get()->getRowArray();
        if (!$brand) {
            return true;
        }

        $allowedListingTypeIds = [];
        $rawIds = $brand['listing_type_ids'] ?? null;

        if (!empty($rawIds) && $rawIds !== '[]' && $rawIds !== 'null') {
            if (is_string($rawIds)) {
                $decoded = json_decode($rawIds, true);
                if (is_array($decoded) && !empty($decoded)) {
                    $allowedListingTypeIds = $decoded;
                } else {
                    $parts = array_filter(array_map('trim', explode(',', $rawIds)));
                    if (!empty($parts)) {
                        $allowedListingTypeIds = $parts;
                    }
                }
            } elseif (is_array($rawIds) && !empty($rawIds)) {
                $allowedListingTypeIds = $rawIds;
            }
        }

        // Fallback to legacy listing_type_id if listing_type_ids did not yield valid IDs
        if (empty($allowedListingTypeIds) && !empty($brand['listing_type_id'])) {
            $allowedListingTypeIds = [$brand['listing_type_id']];
        }

        // If there are no restriction IDs defined on the brand, it is available for all listing types
        if (empty($allowedListingTypeIds)) {
            return true;
        }

        // Resolve $listingTypeId to both numeric ID and lowercase type_name
        $targetId = null;
        $targetName = null;

        if (is_numeric($listingTypeId)) {
            $targetId = (int)$listingTypeId;
            $lt = $db->table('listing_types')->where('id', $targetId)->get()->getRowArray();
            if ($lt) {
                $targetName = strtolower(trim($lt['type_name']));
            }
        } else {
            $targetName = strtolower(trim((string)$listingTypeId));
            $lt = $db->table('listing_types')->where('LOWER(type_name)', $targetName)->get()->getRowArray();
            if ($lt) {
                $targetId = (int)$lt['id'];
            }
        }

        // Check if targetId or targetName matches any allowed listing types
        foreach ($allowedListingTypeIds as $allowed) {
            if (is_numeric($allowed) && $targetId !== null && (int)$allowed === $targetId) {
                return true;
            }
            if (is_string($allowed) && $targetName !== null && strtolower(trim($allowed)) === $targetName) {
                return true;
            }
        }

        return false;
    }
}
