<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SpecialMenu;
use App\Models\SpecialMenuMeal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminSpecialMenuMealController extends Controller {
    private function validated(Request $request): array {
        return $request->validate([
            'category' => ['required', 'string', 'max:100'],
            'name' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:3000'],
            'image_url' => ['nullable', 'url', 'max:2048'],
            'sort_order' => ['required', 'integer', 'min:0'],
        ]);
    }
    public function index(SpecialMenu $specialMenu): JsonResponse {
        return response()->json(['success' => true, 'data' => $specialMenu->meals]);
    }
    public function store(Request $request, SpecialMenu $specialMenu): JsonResponse {
        $meal = $specialMenu->meals()->create($this->validated($request));
        return response()->json(['success' => true, 'data' => $meal], 201);
    }
    public function show(SpecialMenuMeal $meal): JsonResponse {
        return response()->json(['success' => true, 'data' => $meal]);
    }
    public function update(Request $request, SpecialMenuMeal $meal): JsonResponse {
        $meal->update($this->validated($request));
        return response()->json(['success' => true, 'data' => $meal->fresh()]);
    }
    public function destroy(SpecialMenuMeal $meal): JsonResponse {
        $meal->delete();
        return response()->json(['success' => true, 'message' => 'Meal deleted']);
    }
}
