<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\FoodItem;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class AdminFoodItemController extends Controller
{
    public function index(Request $request)
    {
        $data = $request->validate([
            'search' => 'nullable|string|max:100',
            'category' => 'nullable|string|max:255',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $query = FoodItem::query()->latest();

        if (!empty($data['search'])) {
            $query->where(
                'name',
                'like',
                '%' . $data['search'] . '%'
            );
        }

        if (!empty($data['category'])) {
            $query->where('category', $data['category']);
        }

        return response()->json([
            'success' => true,
            'data' => $query->paginate($data['per_page'] ?? 20),
        ]);
    }

    public function categories()
    {
        return response()->json([
            'success' => true,
            'data' => FoodItem::query()
                ->whereNotNull('category')
                ->where('category', '!=', '')
                ->distinct()
                ->orderBy('category')
                ->pluck('category'),
        ]);
    }

    public function show(FoodItem $foodItem)
    {
        return response()->json([
            'success' => true,
            'data' => $foodItem,
        ]);
    }

    private function rules(bool $creating): array
    {
        return [
            'name' => [
                $creating ? 'required' : 'sometimes',
                'string',
                'max:255',
            ],
            'category' => [
                $creating ? 'required' : 'sometimes',
                'string',
                'max:255',
            ],
            'menu_type' => 'nullable|string|max:100',
            'description' => 'nullable|string',
            'price' => [
                $creating ? 'required' : 'sometimes',
                'numeric',
                'min:0',
            ],
            'calories' => 'nullable|integer|min:0',
            'image_url' => 'nullable|url|max:2048',
            'is_available' => 'sometimes|boolean',
        ];
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules(true));

        $foodItem = FoodItem::create($data);

        return response()->json([
            'success' => true,
            'message' => 'Food item created successfully',
            'data' => $foodItem,
        ], 201);
    }

    public function update(Request $request, FoodItem $foodItem)
    {
        $data = $request->validate($this->rules(false));

        $foodItem->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Food item updated successfully',
            'data' => $foodItem->fresh(),
        ]);
    }

    public function updateAvailability(
        Request $request,
        FoodItem $foodItem
    ) {
        $data = $request->validate([
            'is_available' => 'required|boolean',
        ]);

        $foodItem->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Availability updated successfully',
            'data' => $foodItem->fresh(),
        ]);
    }

    public function destroy(FoodItem $foodItem)
    {
        // Preserve order history if order items reference food records.
        if (
            \Illuminate\Support\Facades\Schema::hasTable('order_items') &&
            \Illuminate\Support\Facades\Schema::hasColumn(
                'order_items',
                'food_item_id'
            ) &&
            \Illuminate\Support\Facades\DB::table('order_items')
                ->where('food_item_id', $foodItem->id)
                ->exists()
        ) {
            return response()->json([
                'success' => false,
                'message' => 'This food item has order history. Mark it unavailable instead.',
            ], 409);
        }

        $foodItem->delete();

        return response()->json([
            'success' => true,
            'message' => 'Food item deleted successfully',
        ]);
    }

    public function uploadImage(Request $request)
{
    $request->validate([
        'image' => 'required|image|mimes:jpg,jpeg,png,webp|max:2048',
    ]);

    $path = $request->file('image')
        ->store('food-items', 'public');

    return response()->json([
        'success' => true,
        'message' => 'Image uploaded successfully',
        'data' => [
            'path' => $path,
            'image_url' => url(Storage::url($path)),
        ],
    ]);
}
}
