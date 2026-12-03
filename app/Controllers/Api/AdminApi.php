<?php

namespace App\Controllers\Api;

use App\Controllers\Api\BaseApiController;

class AdminApi extends BaseApiController
{
    protected $format = 'json';

    public function dashboard()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        $user = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();

        $pendingProductsQuery = $db->table('products p')
            ->where('p.status', 'pending');
        
        $pendingEditsQuery = $db->table('product_edit_requests r')
            ->join('products p', 'p.id = r.product_id', 'left')
            ->where('r.status', 'pending');

        if ($jwtUser['role'] === 'admin') {
            $pendingProductsQuery->join('users u', 'u.id = p.seller_id', 'left')->where('u.role !=', 'admin');
            $pendingEditsQuery->join('users u', 'u.id = p.seller_id', 'left')->where('u.role !=', 'admin');
        }

        $stats = [
            'total_users' => $db->table('users')->countAllResults(),
            'total_sellers' => $db->table('users')->whereIn('user_type', ['seller', 'both'])->countAllResults(),
            'total_buyers' => $db->table('users')->whereIn('user_type', ['buyer', 'both'])->countAllResults(),
            'total_products' => $db->table('products')->countAllResults(),
            'pending_products' => $pendingProductsQuery->countAllResults(),
            'pending_edits' => $pendingEditsQuery->countAllResults(),
            'total_orders' => $db->table('orders')->countAllResults(),
            'total_offers' => $db->table('offers')->countAllResults(),
            'successful_deals' => $db->table('offers')->where('status', 'accepted')->countAllResults(),
            'active_subscriptions' => $db->table('user_subscriptions')->where('is_active', 1)->where('expires_at >', date('Y-m-d H:i:s'))->countAllResults(),
        ];

        $recentOffers = $db->table('offers o')
            ->select('o.*, p.title as product_title, b.name as buyer_name, s.name as seller_name')
            ->join('products p', 'p.id = o.product_id', 'left')
            ->join('users b', 'b.id = o.buyer_id', 'left')
            ->join('users s', 's.id = p.seller_id', 'left')
            ->orderBy('o.created_at', 'DESC')
            ->limit(5)
            ->get()->getResultArray();

        return $this->respond([
            'success' => true,
            'data' => [
                'user' => ['id' => (int) $user['id'], 'name' => $user['name'], 'role' => $jwtUser['role']], 
                'stats' => $stats,
                'recent_offers' => $recentOffers
            ],
        ]);
    }

    public function pendingProducts()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        // Check rights for regular admins
        if ($jwtUser['role'] === 'admin') {
            $adminUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
            if ($adminUser && ($adminUser['blocked_from_approvals'] ?? 0)) {
                return $this->respond(['success' => true, 'data' => [], 'message' => 'You are blocked from approvals.']);
            }
        } elseif ($jwtUser['role'] !== 'super_admin') {
            return $this->respond(['success' => false, 'message' => 'Unauthorized'], 403);
        }

        $productsQuery = $db->table('products p')
            ->select('p.*, u.name as seller_name, u.email as seller_email, u.seller_rating_avg, u.seller_rating_count, lt.type_name as listing_category_name, lt.usage_label, u.role as seller_role, p.listing_type')
            ->join('users u', 'u.id = p.seller_id', 'left')
            ->join('listing_types lt', 'lt.type_name = p.listing_type_category', 'left')
            ->where('p.status', 'pending');

        // If the viewer is a regular admin, don't show products uploaded by other admins
        if ($jwtUser['role'] === 'admin') {
            $productsQuery->where('u.role !=', 'admin');
        }

        $products = $productsQuery->orderBy('p.created_at', 'ASC')
            ->get()->getResultArray();

        foreach ($products as &$product) {
            $product['images'] = $db->table('product_images')
                ->where('product_id', $product['id'])
                ->orderBy('display_order', 'ASC')
                ->get()->getResultArray();
        }

        return $this->respond(['success' => true, 'data' => $products]);
    }

    public function users()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        // Check if admin is blocked from user management
        if ($jwtUser['role'] === 'admin') {
            $adminUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
            if ($adminUser && ($adminUser['blocked_from_user_management'] ?? 0)) {
                return $this->respond(['success' => false, 'message' => 'Your access to user management is restricted.'], 403);
            }
        }

        $search = $this->request->getGet('search');
        $type = $this->request->getGet('type');
        $status = $this->request->getGet('status');

        $builder = $db->table('users')
            ->select('id, name, email, mobile, address, pin_code, user_type, role, is_blocked, is_verified, reliability_score, created_at, blocked_seller, blocked_buyer');

        if ($search) {
            $builder->groupStart()
                ->like('name', $search)
                ->orLike('email', $search)
                ->orLike('mobile', $search)
                ->groupEnd();
        }

        if ($type && $type !== 'all') {
            $builder->where('user_type', $type);
        }

        if ($status === 'active') {
            $builder->where('is_blocked', 0)->where('is_verified', 1);
        } elseif ($status === 'suspended') {
            $builder->where('is_blocked', 1);
        } elseif ($status === 'unverified') {
            $builder->where('is_verified', 0)->where('is_blocked', 0);
        }

        $users = $builder->whereNotIn('role', ['admin', 'super_admin'])
            ->orderBy('created_at', 'DESC')
            ->get()->getResultArray();

        foreach ($users as &$u) {
            $u['products_uploaded_count'] = $db->table('products')->where('seller_id', $u['id'])->countAllResults();
            
            // Mask sensitive details for regular admins
            if ($jwtUser['role'] === 'admin') {
                $u['email'] = '********';
                $u['mobile'] = '********';
                $u['address'] = '********';
                $u['pin_code'] = '********';
            }
        }

        return $this->respond(['success' => true, 'data' => $users]);
    }

    /**
     * GET /api/v1/admin/user-reports
     * Returns reports assigned to this admin (pending first).
     */
    public function getUserReports()
    {
        $jwtUser = $this->request->jwt_user;
        $adminId = $jwtUser['user_id'];
        $db      = \Config\Database::connect();

        $reports = $db->table('user_reports r')
            ->select('r.*, reporter.name as reporter_name, reporter.email as reporter_email,
                      reported.name as reported_name, reported.email as reported_email,
                      reported.is_blocked, reported.is_suspended,
                      reviewer.name as reviewed_by_name')
            ->join('users reporter', 'reporter.id = r.reporter_id', 'left')
            ->join('users reported', 'reported.id = r.reported_id', 'left')
            ->join('users reviewer', 'reviewer.id = r.reviewed_by', 'left')
            ->where('r.assigned_admin_id', $adminId)
            ->orderByRaw("FIELD(r.status, 'pending', 'reviewed', 'dismissed'), r.created_at DESC")
            ->get()->getResultArray();

        return $this->respond(['success' => true, 'data' => $reports]);
    }

    /**
     * POST /api/v1/admin/handle-report/:id
     * Admin reviews a report and optionally blocks/suspends/dismisses.
     * Body: action (block | unsuspend | unblock | dismiss), admin_notes (optional)
     */
    public function handleReport(int $reportId)
    {
        $jwtUser = $this->request->jwt_user;
        $adminId = $jwtUser['user_id'];
        $db      = \Config\Database::connect();

        $report = $db->table('user_reports')
            ->where('id', $reportId)
            ->where('assigned_admin_id', $adminId)
            ->get()->getRowArray();

        if (!$report) {
            return $this->respond(['success' => false, 'message' => 'Report not found or not assigned to you'], 404);
        }

        $input      = $this->request->getPost() ?: ($this->request->getJSON(true) ?: []);
        $action     = $input['action'] ?? 'dismiss';
        $adminNotes = $input['admin_notes'] ?? null;

        $reported = $db->table('users')->where('id', $report['reported_id'])->get()->getRowArray();
        if (!$reported) {
            return $this->respond(['success' => false, 'message' => 'Reported user not found'], 404);
        }

        $actionTaken = 'dismissed';

        if ($action === 'block') {
            $db->table('users')->where('id', $reported['id'])->update([
                'is_blocked' => 1,
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
            $actionTaken = 'blocked';
        } elseif ($action === 'unblock') {
            $db->table('users')->where('id', $reported['id'])->update([
                'is_blocked'  => 0,
                'is_suspended' => 0,
                'updated_at'  => date('Y-m-d H:i:s'),
            ]);
            $actionTaken = 'none';
        } elseif ($action === 'unsuspend') {
            $db->table('users')->where('id', $reported['id'])->update([
                'is_suspended'      => 0,
                'suspended_at'      => null,
                'suspension_reason' => null,
                'updated_at'        => date('Y-m-d H:i:s'),
            ]);
            $actionTaken = 'none';
        }

        $db->table('user_reports')->where('id', $reportId)->update([
            'status'      => 'reviewed',
            'reviewed_by' => $adminId,
            'admin_notes' => $adminNotes,
            'action_taken' => $actionTaken,
            'updated_at'  => date('Y-m-d H:i:s'),
        ]);

        return $this->respond(['success' => true, 'message' => 'Report handled successfully', 'action' => $actionTaken]);
    }

    /**
     * GET /api/v1/admin/get-edit-requests
     * Returns pending edit requests for admin review
     */
    public function getEditRequests()
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();
        $builder = $db->table('product_edit_requests r')
            // Gemini-F4_2026-11-28 START
            // ->select('r.*, p.title as original_title, p.product_number, p.original_price, p.price, p.rental_cost, p.rental_deposit, p.listing_type, p.listing_type_category, p.category, p.color, p.used_times, p.has_bill, p.listing_type_category as listing_category_name, u.name as seller_name, u.email as seller_email, u.mobile as seller_mobile, u.seller_rating_avg, u.seller_rating_count, u.reliability_score')
            ->select('r.*, p.title as original_title, p.inclusions as orig_inclusions, p.exclusions as orig_exclusions, p.defects_declarations as orig_defects_declarations, p.product_number, p.original_price, p.price, p.rental_cost, p.rental_deposit, p.listing_type, p.listing_type_category, p.category, p.color, p.used_times, p.has_bill, p.listing_type_category as listing_category_name, u.name as seller_name, u.email as seller_email, u.mobile as seller_mobile, u.seller_rating_avg, u.seller_rating_count, u.reliability_score')
            // Gemini-F4_2026-11-28 END
            ->join('products p', 'p.id = r.product_id', 'left')
            ->join('users u', 'u.id = p.seller_id', 'left')
            ->where('r.status', 'changesPending');

        if (!in_array($jwtUser['role'], ['super_admin', 'superadmin'])) {
            $builder->where('u.role !=', 'admin');
        }

        $requests = $builder->orderBy('r.created_at', 'DESC')
            ->get()->getResultArray();

        foreach ($requests as &$req) {
            $updated = json_decode($req['updated_data'] ?? '{}', true) ?: [];
            $req['title'] = $updated['title'] ?? $req['original_title'] ?? 'Untitled Product';
            $req['price'] = $updated['price'] ?? $req['price'] ?? 0;
            $req['rental_cost'] = $updated['rental_cost'] ?? $req['rental_cost'] ?? 0;
            $req['rental_deposit'] = $updated['rental_deposit'] ?? $req['rental_deposit'] ?? 0;
            $req['original_price'] = $updated['original_price'] ?? $req['original_price'] ?? 0;
            $req['category'] = $updated['category'] ?? $req['category'] ?? '';
            $req['color'] = $updated['color'] ?? $req['color'] ?? '';
            $req['used_times'] = $updated['used_times'] ?? $req['used_times'] ?? 0;
            $req['usage_label'] = $updated['usage_label'] ?? $req['usage_label'] ?? 'Uses';
            $req['description'] = $updated['description'] ?? $updated['condition_description'] ?? '';
            // Gemini-F4_2026-11-28 START
            $req['inclusions'] = array_key_exists('inclusions', $updated) ? $updated['inclusions'] : ($req['orig_inclusions'] ?? null);
            $req['exclusions'] = array_key_exists('exclusions', $updated) ? $updated['exclusions'] : ($req['orig_exclusions'] ?? null);
            $req['defects_declarations'] = array_key_exists('defects_declarations', $updated) ? $updated['defects_declarations'] : ($req['orig_defects_declarations'] ?? null);
            // Gemini-F4_2026-11-28 END

            // Fetch images: temp_images first, then original non-deleted product images
            $tempImages = json_decode($req['temp_images'] ?? '[]', true) ?: [];
            $imgList = [];
            if (!empty($tempImages)) {
                foreach ($tempImages as $tPath) {
                    $imgList[] = ['image_path' => $tPath];
                }
            }
            $prodImages = $db->table('product_images')->where('product_id', $req['product_id'])->orderBy('display_order', 'ASC')->get()->getResultArray();
            foreach ($prodImages as $pImg) {
                $deletedIds = json_decode($req['deleted_images_ids'] ?? '[]', true) ?: [];
                $isDeleted = false;
                foreach ($deletedIds as $del) {
                    if ((is_numeric($del) && (int)$del === (int)$pImg['id']) || (is_array($del) && isset($del['id']) && (int)$del['id'] === (int)$pImg['id'])) {
                        $isDeleted = true;
                        break;
                    }
                }
                if (!$isDeleted) {
                    $imgList[] = ['image_path' => $pImg['image_path']];
                }
            }
            $req['images'] = $imgList;
        }
        unset($req);

        return $this->respond(['success' => true, 'data' => $requests]);
    }

    /**
     * GET /api/v1/admin/get-rejection-templates
     * Returns rejection templates for admin use
     */
    public function getRejectionTemplates()
    {
        $db = \Config\Database::connect();
        $type = $this->request->getGet('type');
        $builder = $db->table('rejection_templates');
        if($type) {
            $builder->where('type', $type);
        }
        $templates = $builder->orderBy('created_at', 'DESC')->get()->getResultArray();
        return $this->respond(['success' => true, 'data' => $templates]);
    }

    /**
     * GET /api/v1/admin/get-product-detail/:id
     * Returns detailed product information for admin review
     */
    public function getProductDetail($id)
    {
        $db = \Config\Database::connect();
        $product = $db->table('products p')
            ->select('p.*, u.name as seller_name, u.email as seller_email, u.mobile as seller_mobile, u.seller_rating_avg, u.seller_rating_count, ob.brand_name as orignal_brand, lt.type_name as listing_category_name')
            ->join('users u', 'u.id = p.seller_id', 'left')
            ->join('orignal_brands ob', 'ob.id = p.orignal_brand_id', 'left')
            ->join('listing_types lt', 'lt.type_name = p.listing_type_category', 'left')
            ->where('p.id', $id)
            ->get()->getRowArray();
        if (!$product) return $this->respond(['success' => false, 'message' => 'Not found'], 404);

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

        $product['images'] = $images;
        return $this->respond(['success' => true, 'data' => $product]);
    }

    /**
     * GET /api/v1/admin/get-edit-comparison/:id
     * Returns edit request comparison data for admin review
     */
    public function getEditComparison($id)
    {
        $db = \Config\Database::connect();
        $request = $db->table('product_edit_requests')->where('id', $id)->get()->getRowArray();
        if (!$request) return $this->respond(['success' => false, 'message' => 'Not found'], 404);

        $original = $db->table('products p')
            ->select('p.*, ob.brand_name as orignal_brand, p.listing_type_category as listing_type_name, p.listing_type_category as listing_category_name')
            ->join('orignal_brands ob', 'ob.id = p.orignal_brand_id', 'left')
            ->where('p.id', $request['product_id'])
            ->get()->getRowArray();

        // Use original_images_snapshot if available, otherwise fetch current product images
        $originalImagesSnapshot = json_decode($request['original_images_snapshot'] ?? '[]', true) ?: [];
        if (!empty($originalImagesSnapshot)) {
            // Build original images array from snapshot
            $originalImages = [];
            foreach ($originalImagesSnapshot as $index => $imagePath) {
                $originalImages[] = [
                    'id' => null, // Snapshot doesn't have IDs
                    'image_path' => $imagePath,
                    'display_order' => $index,
                ];
            }
        } else {
            // Fallback to current product images for backward compatibility
            $originalImages = $db->table('product_images')->where('product_id', $request['product_id'])->get()->getResultArray();
        }

        // Resolve brand name in updated_data if orignal_brand_id is present
        $updatedData = json_decode($request['updated_data'], true) ?: [];
        if (!empty($updatedData['orignal_brand_id'])) {
            $brand = $db->table('orignal_brands')->where('id', $updatedData['orignal_brand_id'])->get()->getRowArray();
            if ($brand) {
                $updatedData['orignal_brand'] = $brand['brand_name'];
            }
        }
        // Resolve listing type name in updated_data if listing_type_category is present
        if (!empty($updatedData['listing_type_category'])) {
            $updatedData['listing_type_name'] = $updatedData['listing_type_category'];
            $updatedData['listing_category_name'] = $updatedData['listing_type_category'];
        }
        $request['updated_data'] = json_encode($updatedData);

        // Decode image-related fields for frontend
        $tempImages = json_decode($request['temp_images'] ?? '[]', true) ?: [];
        $deletedImagesIds = json_decode($request['deleted_images_ids'] ?? '[]', true) ?: [];

        // Handle both old format (IDs only) and new format (with paths) for deleted_images_ids
        // Convert old format to new format for consistency
        $deletedImagesWithPaths = [];
        foreach ($deletedImagesIds as $item) {
            if (is_array($item) && isset($item['id'], $item['image_path'])) {
                // Already in new format
                $deletedImagesWithPaths[] = $item;
            } else {
                // Old format - just ID, need to fetch image path
                $img = $db->table('product_images')->where('id', $item)->get()->getRowArray();
                if ($img) {
                    $deletedImagesWithPaths[] = [
                        'id' => $item,
                        'image_path' => $img['image_path']
                    ];
                }
            }
        }

        return $this->respond([
            'success' => true,
            'data' => [
                'request' => $request,
                'original' => $original,
                'updated_data' => $updatedData,
                'temp_images' => $tempImages,
                'deleted_images_ids' => $deletedImagesWithPaths,
                'original_images' => $originalImages,
            ]
        ]);
    }

    /**
     * POST /api/v1/admin/approve-edit-request/:id
     * Approves and merges an edit request
     */
    public function approveEditRequest($id)
    {
        try {
            $db = \Config\Database::connect();
            $request = $db->table('product_edit_requests')->where('id', $id)->get()->getRowArray();
            if (!$request) return $this->respond(['success' => false, 'message' => 'Edit request not found'], 404);

            $editData = json_decode($request['updated_data'], true) ?: [];
            if (empty($editData)) {
                return $this->respond(['success' => false, 'message' => 'Invalid update data'], 400);
            }
            
            // Get current product data to preserve fields that weren't updated
            $currentProduct = $db->table('products')->where('id', $request['product_id'])->get()->getRowArray();
            if (!$currentProduct) {
                return $this->respond(['success' => false, 'message' => 'Product not found'], 404);
            }
            
            // Merge edit data with current product data (edit data takes precedence for changed fields)
            $mergedData = array_merge($currentProduct, $editData);
            
            // Force status back to approved after merging edit
            $mergedData['status'] = 'approved';
            $mergedData['updated_at'] = date('Y-m-d H:i:s');
            $mergedData['edit_request'] = null;

            // Ensure specifications column is stored as a JSON string
            if (isset($mergedData['specifications']) && (is_array($mergedData['specifications']) || is_object($mergedData['specifications']))) {
                $mergedData['specifications'] = json_encode($mergedData['specifications']);
            }

            //Namrata 15th Sep-Bug178 Start
            if (isset($updatedData['has_bill']) && (int)$updatedData['has_bill'] === 0) {
                $updatedData['bill_image'] = null; 
            }
            //Namrata 15th Sep-Bug178 End

            // Filter to only valid columns of the products table (excluding id and created_at)
            $allowedColumns = $db->getFieldNames('products');
            $productUpdateData = [];
            foreach ($mergedData as $col => $val) {
                if (in_array($col, $allowedColumns, true) && $col !== 'id' && $col !== 'created_at') {
                    $productUpdateData[$col] = $val;
                }
            }
            
            $productUpdate = $db->table('products')->where('id', $request['product_id'])->update($productUpdateData);
            if (!$productUpdate) {
                log_message('error', "Failed to update product ID: {$request['product_id']} for edit request ID: {$id}");
                return $this->respond(['success' => false, 'message' => 'Failed to update product'], 500);
            }

            // Gemini-F2_2026-11-28 START
            SellerApi::syncAllowedLocation(
                $db,
                $productUpdateData['dispatch_state'] ?? '',
                $productUpdateData['dispatch_city'] ?? '',
                true
            );
            // Gemini-F2_2026-11-28 END

            // Handle new temp images - move from temp to permanent location
            $tempImages = json_decode($request['temp_images'] ?? '[]', true);
            if (!empty($tempImages)) {
                foreach ($tempImages as $tempPath) {
                    // Move image from temp to permanent directory
                    $finalPath = str_replace('uploads/products/temp/', 'uploads/products/', $tempPath);
                    $tempFullPath = FCPATH . $tempPath;
                    $finalFullPath = FCPATH . $finalPath;
                    
                    if (file_exists($tempFullPath)) {
                        // Ensure target directory exists
                        $targetDir = dirname($finalFullPath);
                        if (!is_dir($targetDir)) {
                            mkdir($targetDir, 0777, true);
                        }
                        
                        // Move the file
                        if (rename($tempFullPath, $finalFullPath)) {
                            // Insert with final path
                            $db->table('product_images')->insert([
                                'product_id' => $request['product_id'], 
                                'image_path' => $finalPath, 
                                'created_at' => date('Y-m-d H:i:s')
                            ]);
                        }
                    } else {
                        // If temp file doesn't exist, still insert with temp path (fallback)
                        $db->table('product_images')->insert([
                            'product_id' => $request['product_id'], 
                            'image_path' => $tempPath, 
                            'created_at' => date('Y-m-d H:i:s')
                        ]);
                    }
                }
            }

            // Handle deleted images
            $deletedIds = json_decode($request['deleted_images_ids'] ?? '[]', true);
            if (!empty($deletedIds) && is_array($deletedIds)) {
                // Handle both old format (IDs only) and new format (with paths)
                $validIds = [];
                $pathsToDelete = [];
                
                foreach ($deletedIds as $item) {
                    if (is_numeric($item)) {
                        // Old format: just ID
                        $validIds[] = (int)$item;
                    } elseif (is_array($item) && isset($item['id'])) {
                        // New format: array with id and image_path
                        $validIds[] = (int)$item['id'];
                        if (isset($item['image_path'])) {
                            $pathsToDelete[] = $item['image_path'];
                        }
                    }
                }
                
                if (!empty($validIds)) {
                    // Get the image paths before deletion for file cleanup
                    $imagesToDelete = $db->table('product_images')
                        ->whereIn('id', $validIds)
                        ->get()->getResultArray();
                    
                    // Delete from database
                    $db->table('product_images')->whereIn('id', $validIds)->delete();
                    
                    // Delete files from filesystem
                    foreach ($imagesToDelete as $img) {
                        $filePath = FCPATH . $img['image_path'];
                        if (file_exists($filePath)) {
                            @unlink($filePath);
                        }
                    }
                }
                
                // Also delete files from the paths array (new format)
                foreach ($pathsToDelete as $path) {
                    $filePath = FCPATH . $path;
                    if (file_exists($filePath)) {
                        @unlink($filePath);
                    }
                }
            }

            $db->table('product_edit_requests')->where('id', $id)->update(['status' => 'approved', 'updated_at' => date('Y-m-d H:i:s')]);

            // Notify the seller
            if ($currentProduct) {
                $db->table('notifications')->insert([
                    'user_id' => $request['seller_id'],
                    'title' => 'Edit Request Approved',
                    'message' => 'Your edit request for "' . ($currentProduct['title'] ?? 'your product') . '" has been approved and applied.',
                    'type' => 'product_edit',
                    'is_read' => 0,
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
            }

            return $this->respond(['success' => true, 'message' => 'Edit request approved and merged.']);
        } catch (\Exception $e) {
            log_message('error', "Error in approveEditRequest for ID {$id}: " . $e->getMessage());
            return $this->respond(['success' => false, 'message' => 'Server error: ' . $e->getMessage()], 500);
        }
    }

    /**
     * POST /api/v1/admin/reject-edit-request/:id
     * Rejects a seller edit request by product_edit_requests.id
     */
    public function rejectEditRequest($id)
    {
        $db = \Config\Database::connect();
        $remarks = $this->request->getJsonVar('remarks') ?? '';

        $request = $db->table('product_edit_requests')->where('id', $id)->get()->getRowArray();
        if (!$request) {
            return $this->respond(['success' => false, 'message' => 'Edit request not found'], 404);
        }

        // Mark the edit request as rejected and store the admin's remarks so the
        // seller's "My Products" query (which reads per.admin_remarks as edit_remarks)
        // can display the rejection reason to the seller.
        $db->table('product_edit_requests')->where('id', $id)->update([
            'status' => 'changesRejected',
            'admin_remarks' => $remarks,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        // Restore product to approved state (clear pending edit flags).
        // Keep edit_request = 1 so the seller's "My Products" query can still
        // read the rejected status from product_edit_requests via edit_status.
        // Setting it to 0 would cause the seller to see 'approved' instead of
        // the rejected-edit status, because the listing logic only overrides
        // the displayed status when edit_request == 1.
        $db->table('products')->where('id', $request['product_id'])->update([
            'status' => 'approved',
            'edit_request' => 1,
            'pending_reason' => null,
            'previous_data' => null,
            'admin_remarks' => $remarks,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        // Notify the seller
        $product = $db->table('products')->where('id', $request['product_id'])->get()->getRowArray();
        if ($product) {
            $db->table('notifications')->insert([
                'user_id' => $request['seller_id'],
                'title' => 'Edit Request Rejected',
                'message' => 'Your edit request for "' . ($product['title'] ?? 'your product') . '" was rejected by Admin. Reason: ' . ($remarks ?: 'No reason provided'),
                'type' => 'product_edit',
                'is_read' => 0,
                'created_at' => date('Y-m-d H:i:s'),
            ]);
        }

        return $this->respond(['success' => true, 'message' => 'Edit request rejected.']);
    }

    /**
     * POST /api/v1/admin/reject-admin-edit/:id
     * Rejects an admin/superadmin edit on a product by product.id (where pending_reason is set)
     */
    public function rejectAdminEdit($id)
    {
        $db = \Config\Database::connect();
        $remarks = $this->request->getJsonVar('remarks') ?? '';

        $product = $db->table('products')->where('id', $id)->get()->getRowArray();
        if (!$product || !in_array($product['pending_reason'] ?? '', ['admin_edit', 'seller_edit', 'both_edit'])) {
            return $this->respond(['success' => false, 'message' => 'Product pending edit not found'], 404);
        }

        // Restore product from previous_data snapshot
        if (!empty($product['previous_data'])) {
            $previousData = json_decode($product['previous_data'], true);
            if (is_array($previousData)) {
                $restoreFields = [
                    // Gemini-F4_2026-11-28 START
                    // 'title', 'description', 'listing_type', 'listing_type_category',
                    'title', 'description', 'inclusions', 'exclusions', 'defects_declarations', 'listing_type', 'listing_type_category',
                    // Gemini-F4_2026-11-28 END
                    'product_type', 'category', 'sub_category', 'color', 'gender',
                    'used_times', 'original_price', 'price', 'rental_cost', 'rental_deposit',
                    'dispatch_address', 'dispatch_city', 'dispatch_state', 'dispatch_pin_code',
                    'has_bill', 'allow_alter_fitting','bill_image','condition_description',
                ];//Added 'bill_image','condition_description' here //Namrata 15th Sep-Bug178
                $updateData = [];
                foreach ($restoreFields as $field) {
                    if (isset($previousData[$field])) {
                        $updateData[$field] = $previousData[$field];
                    }
                }
                // Restore images from snapshot
                if (isset($previousData['_images']) && is_array($previousData['_images'])) {
                    $db->table('product_images')->where('product_id', $id)->delete();
                    foreach ($previousData['_images'] as $idx => $imgPath) {
                        $db->table('product_images')->insert([
                            'product_id' => $id,
                            'image_path' => $imgPath,
                            'display_order' => $idx,
                            'created_at' => date('Y-m-d H:i:s'),
                        ]);
                    }
                }
                $updateData['status'] = 'approved';
                $updateData['edit_request'] = 0;
                $updateData['pending_reason'] = null;
                $updateData['previous_data'] = null;
                $updateData['admin_remarks'] = $remarks;
                $updateData['updated_at'] = date('Y-m-d H:i:s');
                $db->table('products')->where('id', $id)->update($updateData);
            } else {
                $db->table('products')->where('id', $id)->update([
                    'status' => 'approved',
                    'edit_request' => 0,
                    'pending_reason' => null,
                    'previous_data' => null,
                    'admin_remarks' => $remarks,
                    'updated_at' => date('Y-m-d H:i:s'),
                ]);
            }
        } else {
            $db->table('products')->where('id', $id)->update([
                'status' => 'approved',
                'edit_request' => 0,
                'pending_reason' => null,
                'previous_data' => null,
                'admin_remarks' => $remarks,
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
        }

        // Notify the seller
        $db->table('notifications')->insert([
            'user_id' => $product['seller_id'],
            'title' => 'Product Edit Rejected',
            'message' => 'Your edit request for "' . ($product['title'] ?? 'ID:' . $id) . '" was rejected by Admin. Reason: ' . ($remarks ?: 'No reason provided'),
            'type' => 'product_edit',
            'is_read' => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respond(['success' => true, 'message' => 'Product edit rejected and restored.']);
    }



    /**
     * GET /api/v1/admin/all-offers
     * Returns all offers on the platform
     */
    public function allOffers()
    {
        $db = \Config\Database::connect();
        $offers = $db->table('offers o')
            ->select('o.*, p.title as product_title, p.listing_type, p.original_price, ub.name as buyer_name, us.name as seller_name')
            ->join('products p', 'p.id = o.product_id', 'left')
            ->join('users ub', 'ub.id = o.buyer_id', 'left')
            ->join('users us', 'us.id = o.seller_id', 'left')
            ->orderBy('o.created_at', 'DESC')
            ->get()->getResultArray();
        return $this->respond(['success' => true, 'data' => $offers]);
    }

    /**
     * GET /api/v1/admin/my-offers
     * Returns merged sent and received offers for the current admin
     */
    public function personalOffers()
    {
        $jwtUser = $this->request->jwt_user;
        $db      = \Config\Database::connect();

        // ── Received (admin is seller) – matches SellerApi::offers() ──
        $received = $db->table('offers o')
            ->select('o.*, o.offer_price as offered_price, o.message,
                p.title as product_title, p.product_number, p.listing_type, p.original_price,
                p.rental_cost as product_rental_cost, p.rental_deposit as product_rental_deposit,
                p.views_count as product_views, p.dispatch_city, p.dispatch_state, p.dispatch_pin_code,
                (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) as product_image,
                (SELECT ord.status FROM orders ord WHERE ord.product_id = o.product_id AND ord.buyer_id = o.buyer_id AND ord.status != "cancelled" ORDER BY ord.created_at DESC LIMIT 1) as linked_order_status,
                u.name as buyer_name, u.mobile as buyer_mobile, u.email as buyer_email,
                u.buyer_rating_avg, u.buyer_rating_count,
                u.renter_reliability_score as buyer_reliability_score,
                (SELECT MAX(cv.viewed_at) FROM contact_views cv WHERE cv.user_id = o.buyer_id AND cv.product_id = o.product_id) as contact_viewed_at,
                "received" as perspective')
            ->join('products p', 'p.id = o.product_id', 'left')
            ->join('users u', 'u.id = o.buyer_id', 'left')
            ->where('o.seller_id', $jwtUser['user_id'])
            ->orderBy('o.created_at', 'DESC')
            ->get()->getResultArray();

        // ── Sent (admin is buyer) – matches BuyerApi::myOffers() ──
        $sent = $db->table('offers o')
            ->select('o.*, o.offer_price as offered_price, o.message,
                p.title as product_title, p.listing_type, p.original_price, p.dispatch_city, p.dispatch_state, p.dispatch_pin_code,
                p.rental_cost as product_rental_cost, p.rental_deposit as product_rental_deposit,
                (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1) as product_image,
                (SELECT COUNT(*) FROM offers WHERE product_id = o.product_id AND id != o.id AND status = "accepted" AND listing_type = "sell") as is_product_sold,
                (SELECT COUNT(*) FROM offers WHERE product_id = o.product_id AND id != o.id AND status = "accepted" AND listing_type = "rent" AND rental_start_date <= o.rental_end_date AND rental_end_date >= o.rental_start_date AND p.listing_type = "rent") as is_rental_blocked,
                u.name as seller_name, u.mobile as seller_mobile, u.email as seller_email, u.seller_rating_avg, u.seller_rating_count,
                "sent" as perspective')
            ->join('products p', 'p.id = o.product_id', 'left')
            ->join('users u', 'u.id = o.seller_id', 'left')
            ->where('o.buyer_id', $jwtUser['user_id'])
            ->orderBy('o.created_at', 'DESC')
            ->get()->getResultArray();

        // Attach offer history
        $historyModel = new \App\Models\OfferHistoryModel();
        foreach ($received as &$o) { $o['history'] = $historyModel->getHistoryByOffer($o['id']); }
        foreach ($sent as &$o)     { $o['history'] = $historyModel->getHistoryByOffer($o['id']); }
        unset($o);

        // Booked dates for rental conflict detection (both sent and received offers)
        $sentProductIds = array_unique(array_column($sent, 'product_id'));
        $receivedProductIds = array_unique(array_column($received, 'product_id'));
        $productIds = array_unique(array_merge($sentProductIds, $receivedProductIds));
        $bookedDates = [];
        if (!empty($productIds)) {
            $bookedDates = $db->table('orders')
                ->whereIn('product_id', $productIds)
                ->where('order_type', 'rent')
                ->whereNotIn('status', ['cancelled', 'returned'])
                ->select('product_id, rental_start_date, rental_end_date')
                ->get()->getResultArray();
        }

        $all = array_merge($received, $sent);
        usort($all, fn($a, $b) => strcmp($b['created_at'], $a['created_at']));

        return $this->respond([
            'success'              => true,
            'data'                 => $all,
            'bookedDates'          => $bookedDates,
            'acceptanceLimitDays'  => (float) getSystemSetting('offer_acceptance_limit_days', 7),
            'ratingPeriod'         => (float) getSystemSetting('seller_rating_period_days', 7),
            'rejectionWindowHours' => (float) getSystemSetting('seller_rejection_window_hours', 24),
            'minRentalDays'        => (float) getSystemSetting('min_rental_days', 3),
        ]);
    }
    public function toggleUserStatus($userId)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        if ($jwtUser['role'] === 'admin') {
            $adminUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
            if ($adminUser && ($adminUser['blocked_from_user_management'] ?? 0)) {
                return $this->respond(['success' => false, 'message' => 'Your access to user management is restricted.'], 403);
            }
        }

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        if (!$user) return $this->respond(['success' => false, 'message' => 'User not found'], 404);

        $isActive = !$user['is_blocked'] && $user['is_verified'];
        if ($isActive) {
            $db->table('users')->where('id', $userId)->update(['is_blocked' => 1]);
            $msg = 'User suspended successfully.';
        } else {
            $db->table('users')->where('id', $userId)->update(['is_blocked' => 0, 'is_verified' => 1]);
            $msg = 'User activated successfully.';
        }

        return $this->respond(['success' => true, 'message' => $msg]);
    }

    public function toggleRoleBlock($userId, $role)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        if ($jwtUser['role'] === 'admin') {
            $adminUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
            if ($adminUser && ($adminUser['blocked_from_user_management'] ?? 0)) {
                return $this->respond(['success' => false, 'message' => 'Your access to user management is restricted.'], 403);
            }
        }

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        if (!$user) return $this->respond(['success' => false, 'message' => 'User not found'], 404);

        $col = $role === 'seller' ? 'blocked_seller' : 'blocked_buyer';
        $current = $user[$col] ?? 0;
        $db->table('users')->where('id', $userId)->update([$col => $current ? 0 : 1]);

        // Side effects for blocking/unblocking seller
        if ($role === 'seller') {
            if (!$current) { // Just blocked
                $db->table('products')
                   ->where(['seller_id' => $userId, 'status' => 'approved'])
                   ->update(['status' => 'inactive']);
            } else { // Just unblocked
                $db->table('products')
                   ->where(['seller_id' => $userId, 'status' => 'inactive'])
                   ->update(['status' => 'approved']);
            }
        }

        $action = $current ? 'unblocked' : 'blocked';
        return $this->respond(['success' => true, 'message' => ucfirst($role) . " role {$action} successfully."]);
    }

    public function planCheckoutDetails(int $planId)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();
        $user = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();

        $plan = $db->table('subscription_plans')->where(['id' => $planId, 'is_active' => 1])->get()->getRowArray();
        if (!$plan) return $this->respond(['success' => false, 'message' => 'Plan not found'], 404);

        $planUserType = $plan['user_type'] ?? '';

        // 1. Account global block check
        if (!empty($user['is_blocked'])) {
            return $this->respond(['success' => false, 'message' => 'Your account is blocked. Please contact support.'], 403);
        }

        // 2. Role-specific block check (applies to ALL users including admins if superadmin blocked their role)
        if ($planUserType === 'seller' && !empty($user['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role is blocked by superadmin. You cannot purchase a seller subscription plan.'], 403);
        }
        if ($planUserType === 'buyer' && !empty($user['blocked_buyer'])) {
            return $this->respond(['success' => false, 'message' => 'Your buyer role is blocked by superadmin. You cannot purchase a buyer subscription plan.'], 403);
        }

        // 3. User role/type check (unblocked admins/superadmins are exempt from user_type restriction)
        $userRole = $user['role'] ?? '';
        $userType = $user['user_type'] ?? '';
        $isGlobalAdmin = in_array($userRole, ['admin', 'super_admin', 'superadmin']) || in_array($userType, ['admin', 'super_admin', 'superadmin']);

        if (!$isGlobalAdmin) {
            if ($planUserType === 'seller') {
                if ($userRole !== 'seller' && $userType !== 'seller' && $userType !== 'both') {
                    return $this->respond(['success' => false, 'message' => 'Seller subscription plan requires seller role. Please enable seller role to purchase this plan.'], 403);
                }
            } elseif ($planUserType === 'buyer') {
                if ($userRole !== 'buyer' && $userType !== 'buyer' && $userType !== 'both') {
                    return $this->respond(['success' => false, 'message' => 'Buyer subscription plan requires buyer role. Please enable buyer role to purchase this plan.'], 403);
                }
            }
        }

        $basePrice = (float) $plan['price'];
        $chargeModel = new \App\Models\PlatformChargeModel();
        $activeCharges = $chargeModel->getActiveCharges();

        $totalCharges = 0;
        $breakdown = [];
        foreach ($activeCharges as $charge) {
            $amt = $charge['charge_type'] === 'percentage' ? ($basePrice * $charge['charge_value'] / 100) : (float)$charge['charge_value'];
            $totalCharges += $amt;
            $breakdown[] = ['name' => $charge['charge_name'], 'type' => $charge['charge_type'], 'value' => $charge['charge_value'], 'amount' => $amt];
        }

        $settingsRows = $db->table('system_settings')
            ->whereIn('setting_key', ['referral_max_discount_percent', 'referral_min_purchase'])
            ->get()->getResultArray();
        $cfg = [];
        foreach ($settingsRows as $s) $cfg[$s['setting_key']] = $s['setting_value'];
        $maxPercent = (float) ((isset($cfg['referral_max_discount_percent']) && $cfg['referral_max_discount_percent'] !== '') ? $cfg['referral_max_discount_percent'] : 50);

        $referralDiscount = 0;
        $referralBalance = (float)($user['referral_balance'] ?? 0);
        $hasUsed = (int)($user['has_used_referral'] ?? 0);
        $expiry = $user['referral_expires_at'] ?? null;
        if ($expiry && $expiry !== '0000-00-00 00:00:00' && strtotime($expiry) <= time()) {
            $referralBalance = 0.0;
        }
        if ($referralBalance > 0 && $hasUsed === 0) {
            if (!$expiry || $expiry === '' || $expiry === '0000-00-00 00:00:00' || strtotime($expiry) > time()) {
                $rawDiscount = round($referralBalance * $maxPercent / 100, 2);
                $referralDiscount = min($rawDiscount, $basePrice);
            }
        }

        return $this->respond([
            'success' => true,
            'data' => [
                'plan' => $plan,
                'user' => ['name' => $user['name'], 'email' => $user['email'], 'mobile' => $user['mobile_number'] ?? '', 'address' => $user['address'] ?? ''],
                'charge_breakdown' => $breakdown,
                'total_charges' => $totalCharges,
                'referral_discount' => $referralDiscount,
                'total_referral_balance' => $referralBalance,
                'referral_min_purchase' => 0,
                'total' => max(0, $basePrice + $totalCharges - $referralDiscount)
            ]
        ]);
    }

    //Namrata 14th Sep-Bug203 Start
    /*
    public function applyCoupon()
    {
        $data = $this->request->getJSON(true);
        $code = strtoupper(trim($data['code'] ?? ''));
        $planId = (int)($data['plan_id'] ?? 0);
        $db = \Config\Database::connect();

        if (!$code)
            return $this->respond(['success' => false, 'message' => 'Coupon code is required'], 400);

        $plan = $db->table('subscription_plans')->where('id', $planId)->get()->getRowArray();
        if (!$plan) return $this->respond(['success' => false, 'message' => 'Plan not found'], 404);

        $coupon = $db->table('coupons')->where(['code' => $code, 'is_active' => 1])->get()->getRowArray();
        if (!$coupon) return $this->respond(['success' => false, 'message' => 'Invalid or expired coupon code.']);

        // ── Expiry check ──────────────────────────────────────────────────────
        $cpnExpiresAt = $coupon['valid_until'] ?? $coupon['expires_at'] ?? null;
        if ($cpnExpiresAt && strtotime($cpnExpiresAt) < time())
            return $this->respond(['success' => false, 'message' => 'Coupon has expired.']);

        // ── Per-user usage limit ──────────────────────────────────────────────
        if ($coupon['usage_limit'] !== null && (int)$coupon['usage_limit'] > 0) {
            $jwtUser     = $this->request->jwt_user;
            $adminUserId = $jwtUser['user_id'];
            $userUsedCount = $db->table('coupon_usage')
                ->where('coupon_id', $coupon['id'])
                ->where('user_id', $adminUserId)
                ->countAllResults();
            if ($userUsedCount >= (int)$coupon['usage_limit'])
                return $this->respond(['success' => false, 'message' => 'You have already used this coupon the maximum number of times.']);
        }

        // ── Minimum purchase check ────────────────────────────────────────────
        $cpnMinPurchase = (float)($coupon['min_order_amount'] ?? $coupon['min_purchase'] ?? 0);
        if ((float)$plan['price'] < $cpnMinPurchase)
            return $this->respond(['success' => false, 'message' => 'Minimum purchase for this coupon is ₹' . $cpnMinPurchase]);

        // ── Calculate discount ────────────────────────────────────────────────
        $discount = $coupon['discount_type'] === 'percentage'
            ? ($plan['price'] * $coupon['discount_value'] / 100)
            : (float)$coupon['discount_value'];
        if ($coupon['max_discount'] && $discount > $coupon['max_discount'])
            $discount = $coupon['max_discount'];

        return $this->respond(['success' => true, 'message' => 'Coupon applied!', 'data' => ['discount' => round($discount, 2)]]);
    }
    */
    public function applyCoupon()
    {
        $jwtUser = $this->request->jwt_user;

        $data = $this->request->getJSON(true);
        $code = strtoupper(trim($data['code'] ?? ''));
        $planId = (int) ($data['plan_id'] ?? 0);
        $db = \Config\Database::connect();

        if (!$code)
            return $this->respond(['success' => false, 'message' => getAppMessage('coupon_code_required')], 400);

        $plan = $db->table('subscription_plans')->where('id', $planId)->get()->getRowArray();
        if (!$plan)
            return $this->respond(['success' => false, 'message' => getAppMessage('plan_not_found')], 404);

        $coupon = $db->table('coupons')->where(['code' => $code, 'is_active' => 1])->get()->getRowArray();
        if (!$coupon)
            return $this->respond(['success' => false, 'message' => getAppMessage('invalid_coupon_code')]);

        // ── Expiry check ──────────────────────────────────────────────────────
        $cpnExpiresAt = $coupon['valid_until'] ?? $coupon['expires_at'] ?? null;
        if ($cpnExpiresAt && strtotime($cpnExpiresAt) < time())
            return $this->respond(['success' => false, 'message' => getAppMessage('invalid_coupon_code')]);

        // ── Per-user usage limit ──────────────────────────────────────────────
        if ($coupon['usage_limit'] !== null && (int) $coupon['usage_limit'] > 0) {
            $adminUserId = $jwtUser['user_id'];
            $userUsedCount = $db->table('coupon_usage')
                ->where('coupon_id', $coupon['id'])
                ->where('user_id', $adminUserId)
                ->countAllResults();
            if ($userUsedCount >= (int) $coupon['usage_limit'])
                return $this->respond(['success' => false, 'message' => getAppMessage('coupon_usage_limit_reached')]);
        }

        // ── Minimum purchase check ────────────────────────────────────────────
        $cpnMinPurchase = (float) ($coupon['min_order_amount'] ?? $coupon['min_purchase'] ?? 0);
        if ((float) $plan['price'] < $cpnMinPurchase)
            return $this->respond(['success' => false, 'message' => getAppMessage('coupon_min_purchase', null, ['amount' => $cpnMinPurchase])]);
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
                foreach ($settingsRows as $s)
                    $cfg[$s['setting_key']] = $s['setting_value'];

                $maxPercent = (float) ((isset($cfg['referral_max_discount_percent']) && $cfg['referral_max_discount_percent'] !== '') ? $cfg['referral_max_discount_percent'] : 50);
                $minPurchase = (float) ((isset($cfg['referral_min_purchase']) && $cfg['referral_min_purchase'] !== '') ? $cfg['referral_min_purchase'] : 0);

                $basePrice = (float) $plan['price'];
                if ($basePrice >= $minPurchase) {
                    $rawDiscount = round($referralBalance * $maxPercent / 100, 2);
                    $refDiscount = min($rawDiscount, $basePrice);
                }
            }
        }

        // ── Calculate discount ────────────────────────────────────────────────
        $discount = $coupon['discount_type'] === 'percentage'
            ? ($plan['price'] * $coupon['discount_value'] / 100)
            : (float) $coupon['discount_value'];
        if ($coupon['max_discount'] && $discount > $coupon['max_discount'])
            $discount = $coupon['max_discount'];
        $discount = round($discount, 2);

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
        if ($discount > $remainingPayable) {
            return $this->respond([
                'success' => false,
                'message' => getAppMessage('coupon_discount_exceeds_remaining_amount', 'Coupon code cannot be applied because the coupon discount exceeds the remaining plan price after referral credit.')
            ], 400);
        }

        return $this->respond(['success' => true, 'message' => getAppMessage('coupon_applied_successfully', 'Coupon applied successfully!'), 'data' => ['discount' => round($discount, 2)]]);
    }
    //Namrata 14th Sep-Bug203 End
    //Namrata 14th Sep-Bug203 Start
    /*
    public function initiatePayment()
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $data = $this->request->getJSON(true);
        $db = \Config\Database::connect();

        $planId = (int)($data['plan_id'] ?? 0);
        $couponCode = strtoupper(trim($data['coupon_code'] ?? ''));
        $callbackUrl = trim($data['callback_url'] ?? '');
        $useReferral = (bool)($data['use_referral'] ?? true);

        $plan = $db->table('subscription_plans')->where(['id' => $planId, 'is_active' => 1])->get()->getRowArray();
        if (!$plan) return $this->respond(['success' => false, 'message' => 'Invalid or inactive plan.'], 404);

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        $planUserType = $plan['user_type'] ?? '';

        // 1. Account global block check
        if (!empty($user['is_blocked'])) {
            return $this->respond(['success' => false, 'message' => 'Your account is blocked. Please contact support.'], 403);
        }

        // 2. Role-specific block check (applies to ALL users including admins if superadmin blocked their role)
        if ($planUserType === 'seller' && !empty($user['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => 'Your seller role is blocked by superadmin. You cannot purchase a seller subscription plan.'], 403);
        }
        if ($planUserType === 'buyer' && !empty($user['blocked_buyer'])) {
            return $this->respond(['success' => false, 'message' => 'Your buyer role is blocked by superadmin. You cannot purchase a buyer subscription plan.'], 403);
        }

        // 3. User role/type check (unblocked admins/superadmins are exempt from user_type restriction)
        $userRole = $user['role'] ?? '';
        $userType = $user['user_type'] ?? '';
        $isGlobalAdmin = in_array($userRole, ['admin', 'super_admin', 'superadmin']) || in_array($userType, ['admin', 'super_admin', 'superadmin']);

        if (!$isGlobalAdmin) {
            if ($planUserType === 'seller') {
                if ($userRole !== 'seller' && $userType !== 'seller' && $userType !== 'both') {
                    return $this->respond(['success' => false, 'message' => 'Seller subscription plan requires seller role. Please enable seller role to purchase this plan.'], 403);
                }
            } elseif ($planUserType === 'buyer') {
                if ($userRole !== 'buyer' && $userType !== 'buyer' && $userType !== 'both') {
                    return $this->respond(['success' => false, 'message' => 'Buyer subscription plan requires buyer role. Please enable buyer role to purchase this plan.'], 403);
                }
            }
        }

        $basePrice = (float)$plan['price'];
        $chargeModel = new \App\Models\PlatformChargeModel();
        $totalCharges = 0;
        foreach ($chargeModel->getActiveCharges() as $c) {
            $totalCharges += $c['charge_type'] === 'percentage' ? ($basePrice * $c['charge_value'] / 100) : (float)$c['charge_value'];
        }

        $discount = 0;
        $couponId = null;
        if ($couponCode) {
            $cpn = $db->table('coupons')->where(['code' => $couponCode, 'is_active' => 1])->get()->getRowArray();
            $cpnMinPurchase = (float)($cpn['min_order_amount'] ?? $cpn['min_purchase'] ?? 0);
            $cpnExpiresAt = $cpn['valid_until'] ?? $cpn['expires_at'] ?? null;

            // Per-user usage limit check
            $cpnUserUsed = 0;
            if ($cpn && $cpn['usage_limit'] !== null && (int)$cpn['usage_limit'] > 0) {
                $cpnUserUsed = $db->table('coupon_usage')
                    ->where('coupon_id', $cpn['id'])
                    ->where('user_id', $userId)
                    ->countAllResults();
            }

            if (
                $cpn && $basePrice >= $cpnMinPurchase
                && (!$cpnExpiresAt || strtotime($cpnExpiresAt) >= time())
                && ($cpn['usage_limit'] === null || (int)$cpn['usage_limit'] <= 0 || $cpnUserUsed < (int)$cpn['usage_limit'])
            ) {
                $discount = $cpn['discount_type'] === 'percentage' ? ($basePrice * $cpn['discount_value'] / 100) : (float)$cpn['discount_value'];
                if ($cpn['max_discount'] && $discount > $cpn['max_discount']) $discount = $cpn['max_discount'];
                $couponId = $cpn['id'];
            }
        }

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        $referralDiscount = 0;
        $referralBalance = (float)($user['referral_balance'] ?? 0);
        $exp = $user['referral_expires_at'] ?? null;
        if ($exp && $exp !== '0000-00-00 00:00:00' && strtotime($exp) <= time()) {
            $referralBalance = 0.0;
        }
        if ($useReferral && $referralBalance > 0 && (int)($user['has_used_referral'] ?? 0) === 0) {
            if (!$exp || $exp === '0000-00-00 00:00:00' || strtotime($exp) > time()) {
                $settingsRows = $db->table('system_settings')
                    ->whereIn('setting_key', ['referral_max_discount_percent'])
                    ->get()->getResultArray();
                $cfg = [];
                foreach ($settingsRows as $s) $cfg[$s['setting_key']] = $s['setting_value'];
                $maxPercent = (float) ((isset($cfg['referral_max_discount_percent']) && $cfg['referral_max_discount_percent'] !== '') ? $cfg['referral_max_discount_percent'] : 50);

                $rawDiscount = round($referralBalance * $maxPercent / 100, 2);
                $referralDiscount = min($rawDiscount, $basePrice);
            }
        }

        $final = max(1, ($basePrice + $totalCharges) - $discount - $referralDiscount);
        $merchantOrderId = 'SUB-ADM-' . $userId . '-' . time();
        $redirectUrl = $callbackUrl ? str_replace('{id}', $merchantOrderId, $callbackUrl) : base_url("admin/payment-callback?id={$merchantOrderId}");

        $payload = ['merchantOrderId' => $merchantOrderId, 'amount' => (int)($final * 100), 'paymentFlow' => ['type' => 'PG_CHECKOUT', 'merchantUrls' => ['redirectUrl' => $redirectUrl]]];

        // Always insert with starts_at = NOW for the pending record.
        // verifyPayment will recalculate the correct stacking dates after payment confirms.
        $nowStr = date('Y-m-d H:i:s');
        $durationHours = (float) $plan['duration_hours'];
        $pendingExpiry = $durationHours > 0
            ? date('Y-m-d H:i:s', time() + (int)round($durationHours * 3600))
            : '2099-12-31 23:59:59';

        $db->table('user_subscriptions')->insert([
            'user_id' => $userId, 'plan_id' => $planId, 'coupon_id' => $couponId, 'starts_at' => $nowStr, 'expires_at' => $pendingExpiry,
            'usage_count' => 0, 'is_active' => 0, 'payment_status' => 'pending', 'amount_paid' => $final,
            'referral_discount_applied' => $referralDiscount, 'merchant_transaction_id' => $merchantOrderId,
        ]);

        $phonepe = new \App\Libraries\PhonePe();
        $res = $phonepe->createPayment($payload);
        if (isset($res['redirectUrl'])) {
            return $this->respond(['success' => true, 'data' => ['redirect_url' => $res['redirectUrl'], 'merchant_order_id' => $merchantOrderId]]);
        }
        return $this->respond(['success' => false, 'message' => 'Payment initiation failed.']);
    }
    */
    public function initiatePayment()
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $data = $this->request->getJSON(true);
        $db = \Config\Database::connect();

        $planId = (int) ($data['plan_id'] ?? 0);
        $couponCode = strtoupper(trim($data['coupon_code'] ?? ''));
        $callbackUrl = trim($data['callback_url'] ?? '');
        $useReferral = (bool) ($data['use_referral'] ?? true);

        $plan = $db->table('subscription_plans')->where(['id' => $planId, 'is_active' => 1])->get()->getRowArray();
        if (!$plan)
            return $this->respond(['success' => false, 'message' => getAppMessage('plan_not_found')], 404);

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        $planUserType = $plan['user_type'] ?? '';

        // 1. Account global block check
        if (!empty($user['is_blocked'])) {
            return $this->respond(['success' => false, 'message' => getAppMessage('user_account_blocked')], 403);
        }

        // 2. Role-specific block check (applies to ALL users including admins if superadmin blocked their role)
        if ($planUserType === 'seller' && !empty($user['blocked_seller'])) {
            return $this->respond(['success' => false, 'message' => getAppMessage('user_seller_role_blocked')], 403);
        }
        if ($planUserType === 'buyer' && !empty($user['blocked_buyer'])) {
            return $this->respond(['success' => false, 'message' => getAppMessage('user_buyer_role_blocked')], 403);
        }

        // 3. User role/type check (unblocked admins/superadmins are exempt from user_type restriction) 
        $userRole = $user['role'] ?? '';
        $userType = $user['user_type'] ?? '';
        $isGlobalAdmin = in_array($userRole, ['admin', 'super_admin', 'superadmin']) || in_array($userType, ['admin', 'super_admin', 'superadmin']);

        if (!$isGlobalAdmin) {
            if ($planUserType === 'seller') {
                if ($userRole !== 'seller' && $userType !== 'seller' && $userType !== 'both') {
                    return $this->respond(['success' => false, 'message' => getAppMessage('user_seller_role_blocked')], 403);
                }
            } elseif ($planUserType === 'buyer') {
                if ($userRole !== 'buyer' && $userType !== 'buyer' && $userType !== 'both') {
                    return $this->respond(['success' => false, 'message' => getAppMessage('user_buyer_role_blocked')], 403);
                }
            }
        }

        $basePrice = (float) $plan['price'];
        $chargeModel = new \App\Models\PlatformChargeModel();
        $totalCharges = 0;
        foreach ($chargeModel->getActiveCharges() as $c) {
            $totalCharges += $c['charge_type'] === 'percentage' ? ($basePrice * $c['charge_value'] / 100) : (float) $c['charge_value'];
        }

        $discount = 0;
        $couponId = null;
        if ($couponCode) {
            $cpn = $db->table('coupons')->where(['code' => $couponCode, 'is_active' => 1])->get()->getRowArray();
            $cpnMinPurchase = (float) ($cpn['min_order_amount'] ?? $cpn['min_purchase'] ?? 0);
            $cpnExpiresAt = $cpn['valid_until'] ?? $cpn['expires_at'] ?? null;

            // Per-user usage limit check
            $cpnUserUsed = 0;
            if ($cpn && $cpn['usage_limit'] !== null && (int) $cpn['usage_limit'] > 0) {
                $cpnUserUsed = $db->table('coupon_usage')
                    ->where('coupon_id', $cpn['id'])
                    ->where('user_id', $userId)
                    ->countAllResults();
            }

            if (
                $cpn && $basePrice >= $cpnMinPurchase
                && (!$cpnExpiresAt || strtotime($cpnExpiresAt) >= time())
                && ($cpn['usage_limit'] === null || (int) $cpn['usage_limit'] <= 0 || $cpnUserUsed < (int) $cpn['usage_limit'])
            ) {
                $discount = $cpn['discount_type'] === 'percentage' ? ($basePrice * $cpn['discount_value'] / 100) : (float) $cpn['discount_value'];
                if ($cpn['max_discount'] && $discount > $cpn['max_discount'])
                    $discount = $cpn['max_discount'];
                $couponId = $cpn['id'];
            }
        }

        $user = $db->table('users')->where('id', $userId)->get()->getRowArray();
        $referralDiscount = 0;
        $referralBalance = (float) ($user['referral_balance'] ?? 0);
        $exp = $user['referral_expires_at'] ?? null;
        if ($exp && $exp !== '0000-00-00 00:00:00' && strtotime($exp) <= time()) {
            $referralBalance = 0.0;
        }
        if ($useReferral && $referralBalance > 0) {
            if (!$exp || $exp === '' || $exp === '0000-00-00 00:00:00' || strtotime($exp) > time()) {
                $settingsRows = $db->table('system_settings')
                    ->whereIn('setting_key', ['referral_max_discount_percent', 'referral_min_purchase'])
                    ->get()->getResultArray();
                $cfg = [];
                foreach ($settingsRows as $s)
                    $cfg[$s['setting_key']] = $s['setting_value'];
                $maxPercent = (float) ((isset($cfg['referral_max_discount_percent']) && $cfg['referral_max_discount_percent'] !== '') ? $cfg['referral_max_discount_percent'] : 50);

                $minPurchase = (float) ((isset($cfg['referral_min_purchase']) && $cfg['referral_min_purchase'] !== '') ? $cfg['referral_min_purchase'] : 0);

                if ($basePrice >= $minPurchase) {
                    $rawDiscount = round($referralBalance * $maxPercent / 100, 2);
                    $referralDiscount = min($rawDiscount, $basePrice);
                }
            }
        }

        // When referral fully covers the plan base price, coupon is not applicable.
        // When referral is partial, both referral + coupon discounts stack.
        if ($referralDiscount >= $basePrice && $basePrice > 0) {
            $discount = 0;
            $couponId = null;
        } else {
            $discount = min($discount, max(0.0, $basePrice - $referralDiscount));
        }



        $final = max(1, ($basePrice + $totalCharges) - $discount - $referralDiscount);
        $merchantOrderId = 'SUB-ADM-' . $userId . '-' . time();
        $redirectUrl = $callbackUrl ? str_replace('{id}', $merchantOrderId, $callbackUrl) : base_url("admin/payment-callback?id={$merchantOrderId}");

        $payload = ['merchantOrderId' => $merchantOrderId, 'amount' => (int) ($final * 100), 'paymentFlow' => ['type' => 'PG_CHECKOUT', 'merchantUrls' => ['redirectUrl' => $redirectUrl]]];

        // Always insert with starts_at = NOW for the pending record.
        // verifyPayment will recalculate the correct stacking dates after payment confirms.
        $nowStr = date('Y-m-d H:i:s');
        $durationHours = (float) $plan['duration_hours'];
        $pendingExpiry = $durationHours > 0
            ? date('Y-m-d H:i:s', time() + (int) round($durationHours * 3600))
            : '2099-12-31 23:59:59';

        $db->table('user_subscriptions')->insert([
            'user_id' => $userId,
            'plan_id' => $planId,
            'coupon_id' => $couponId,
            'starts_at' => $nowStr,
            'expires_at' => $pendingExpiry,
            'usage_count' => 0,
            'is_active' => 0,
            'payment_status' => 'pending',
            'amount_paid' => $final,
            'referral_discount_applied' => $referralDiscount,
            'merchant_transaction_id' => $merchantOrderId,
            'coupon_discount_applied' => $discount//Namrata 14th Sep-Bug208
        ]);

        $phonepe = new \App\Libraries\PhonePe();
        $res = $phonepe->createPayment($payload);
        if (isset($res['redirectUrl'])) {
            return $this->respond(['success' => true, 'data' => ['redirect_url' => $res['redirectUrl'], 'merchant_order_id' => $merchantOrderId]]);
        }
        return $this->respond(['success' => false, 'message' => getAppMessage('Payment_initiation_failed')]);
    }
    //Namrata 14th Sep-Bug203 End

    public function verifyPayment()
    {
        $id = $this->request->getGet('id');
        $db = \Config\Database::connect();
        $dbSub = $db->table('user_subscriptions')->where('merchant_transaction_id', $id)->get()->getRowArray();
        if (!$dbSub) return $this->respond(['status' => 'error', 'message' => 'Transaction not found'], 404);
        if ($dbSub['is_active'] == 1) return $this->respond(['status' => 'success', 'message' => 'Already active']);

        $phonepe = new \App\Libraries\PhonePe();
        $status = $phonepe->getOrderStatus($id);
        $state = $status['state'] ?? ($status['data']['state'] ?? 'PENDING');

        if ($state === 'COMPLETED') {
            $plan = $db->table('subscription_plans')->where('id', $dbSub['plan_id'])->get()->getRowArray();
            
            // Stacking Logic: Find the latest expiry among active plans of the SAME user type (buyer/seller)
            $latestActive = $db->table('user_subscriptions us')
                ->join('subscription_plans sp', 'sp.id = us.plan_id')
                ->where('us.user_id', $dbSub['user_id'])
                ->where('us.is_active', 1)
                ->where('sp.user_type', $plan['user_type'])
                ->where('us.expires_at >', date('Y-m-d H:i:s'))
                ->orderBy('us.expires_at', 'DESC')
                ->get()->getRowArray();

            $durationHours = (float) $plan['duration_hours'];
            $startsAt  = $latestActive ? $latestActive['expires_at'] : date('Y-m-d H:i:s');
            $baseTime  = $latestActive ? strtotime($latestActive['expires_at']) : time();
            $expiresAt = $durationHours > 0
                ? date('Y-m-d H:i:s', $baseTime + (int)round($durationHours * 3600))
                : '2099-12-31 23:59:59';

            $db->table('user_subscriptions')->where('id', $dbSub['id'])->update([
                'is_active' => 1,
                'payment_status' => 'paid',
                'starts_at' => $startsAt,
                'expires_at' => $expiresAt,
                'updated_at' => date('Y-m-d H:i:s')
            ]);

            if (!empty($dbSub['coupon_id'])) {
                $cId = (int)$dbSub['coupon_id'];
                $existingUsage = $db->table('coupon_usage')->where(['coupon_id' => $cId, 'user_id' => $dbSub['user_id']])->get()->getRowArray();
                
                    $db->table('coupon_usage')->insert([
                        'coupon_id' => $cId,
                        'user_id'   => $dbSub['user_id'],
                        'used_at'   => date('Y-m-d H:i:s')
                    ]);
                
                $db->query("UPDATE coupons SET used_count = used_count + 1 WHERE id = ?", [$cId]);
            }
            $this->recalibrateUserSubscriptions($dbSub['user_id'], $plan['user_type']);
            
            // Sync with users table (Set to the absolute latest expiry)
            $db->table('users')->where('id', $dbSub['user_id'])->update([
                'subscription_tier' => $plan['name'],
                'subscription_expires_at' => $expiresAt,
                'updated_at' => date('Y-m-d H:i:s')
            ]);
            
            // Deduct only the used referral discount from balance (not zero the whole balance)
            if ((float) $dbSub['referral_discount_applied'] > 0) {
                $subUser = $db->table('users')->where('id', $dbSub['user_id'])->get()->getRowArray();
                $newBalance = max(0, (float)($subUser['referral_balance'] ?? 0) - (float)$dbSub['referral_discount_applied']);
                $db->table('users')->where('id', $dbSub['user_id'])->update([
                    'referral_balance' => $newBalance,
                    'updated_at'       => date('Y-m-d H:i:s'),
                ]);
            }
            
            $db->table('transactions')->insert([
                'user_id' => $dbSub['user_id'], 
                'type' => 'subscription', 
                'amount' => $dbSub['amount_paid'], 
                'description' => 'Subscription Stacking: ' . $plan['name'], 
                'payment_method' => 'online', 
                'payment_status' => 'completed', 
                'transaction_id' => $id, 
                'created_at' => date('Y-m-d H:i:s')
            ]);
            return $this->respond(['status' => 'success', 'message' => 'Payment verified and plans stacked!']);
        }

        if ($state === 'FAILED' || $state === 'CANCELLED') {
            $db->table('user_subscriptions')->where('id', $dbSub['id'])->update([
                'payment_status' => 'failed',
                'updated_at'     => date('Y-m-d H:i:s'),
            ]);
            return $this->respond(['status' => 'failed', 'message' => 'Payment failed or was cancelled.']);
        }

        return $this->respond(['status' => 'pending', 'message' => 'Payment is being processed…', 'state' => $state]);
    }

    public function userAuditLogs($userId)
    {
        $jwtUser = $this->request->jwt_user;
        $db = \Config\Database::connect();

        if ($jwtUser['role'] === 'admin') {
            $adminUser = $db->table('users')->where('id', $jwtUser['user_id'])->get()->getRowArray();
            if ($adminUser && ($adminUser['blocked_from_user_management'] ?? 0)) {
                return $this->respond(['success' => false, 'message' => 'Your access to user management is restricted.'], 403);
            }
        }

        $logs = $db->table('user_audit_trails a')
            ->select('a.*, u.name as admin_name')
            ->join('users u', 'u.id = a.admin_id', 'left')
            ->where('a.user_id', $userId)
            ->orderBy('a.created_at', 'DESC')
            ->get()->getResultArray();
        return $this->respond(['success' => true, 'data' => $logs]);
    }

    /**
     * POST /api/v1/admin/activate-free-plan/{planId}
     * Activates a free plan without payment gateway (admin context)
     */
    public function activateFreePlan($planId)
    {
        $jwtUser = $this->request->jwt_user;
        $userId = $jwtUser['user_id'];
        $db = \Config\Database::connect();

        $plan = $db->table('subscription_plans')
            ->where(['id' => $planId, 'is_active' => 1])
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
            'user_id'                   => $userId,
            'plan_id'                   => $plan['id'],
            'coupon_id'                 => null,
            'starts_at'                 => $now,
            'expires_at'                => $expiryDate,
            'usage_count'               => 0,
            'is_active'                 => 1,
            'payment_status'            => 'paid',
            'amount_paid'               => 0,
            'referral_discount_applied' => 0,
            'merchant_transaction_id'   => null,
            'created_at'                => $now,
            'updated_at'                => $now,
        ]);
        if (!$inserted) {
            return $this->respond(['success' => false, 'message' => 'Failed to activate subscription'], 500);
        }

        // $this->recalibrateUserSubscriptions($userId, $plan['user_type']);

        return $this->respond(['success' => true, 'message' => 'Plan activated successfully']);
    }
}
