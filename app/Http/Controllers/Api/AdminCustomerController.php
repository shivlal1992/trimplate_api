<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;

class AdminCustomerController extends Controller
{
    // GET /api/admin/customers
    public function index(Request $request)
    {
        $customers = User::query()
            ->withCount('orders')
            ->when($request->filled('search'), function ($query) use ($request) {
                $search = $request->input('search');

                $query->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                      ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->latest()
            ->paginate(20);

        return response()->json([
            'success' => true,
            'data' => $customers,
        ]);
    }

    // GET /api/admin/customers/{id}
    public function show($id)
    {
        $customer = User::withCount('orders')->findOrFail($id);

        $orders = $customer->orders()
            ->latest()
            ->paginate(10);

        return response()->json([
            'success' => true,
            'data' => [
                'customer' => $customer,
                'orders' => $orders,
            ],
        ]);
    }
}
