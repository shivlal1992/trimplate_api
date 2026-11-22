<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\FoodCategory;
use App\Models\FoodItem;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminFoodCategoryController extends Controller
{
    public function index()
    {
        return response()->json([
            'success' => true,
            'data' => FoodCategory::orderBy('name')->get(),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255|unique:food_categories,name',
            'description' => 'nullable|string',
            'is_active' => 'boolean',
        ]);

        $category = FoodCategory::create($data);

        return response()->json([
            'success' => true,
            'data' => $category,
        ], 201);
    }

    public function update(Request $request, FoodCategory $category)
    {
        $data = $request->validate([
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:255',
                Rule::unique('food_categories', 'name')
                    ->ignore($category->id),
            ],
            'description' => 'nullable|string',
            'is_active' => 'boolean',
        ]);

        if (isset($data['name']) && $data['name'] !== $category->name) {
            FoodItem::where('category', $category->name)
                ->update(['category' => $data['name']]);
        }

        $category->update($data);

        return response()->json([
            'success' => true,
            'data' => $category,
        ]);
    }

    public function destroy(FoodCategory $category)
    {
        if (FoodItem::where('category', $category->name)->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot delete a category containing food items.',
            ], 422);
        }

        $category->delete();

        return response()->json([
            'success' => true,
            'message' => 'Category deleted successfully',
        ]);
    }
}