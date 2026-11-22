<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SpecialMenu;
use Illuminate\Http\JsonResponse;

class SpecialMenuController extends Controller {
    public function index(): JsonResponse {
        return response()->json(['success' => true, 'data' => SpecialMenu::where('is_active', true)->orderBy('sort_order')->orderBy('id')->get()]);
    }
    public function show(string $slug): JsonResponse {
        $menu = SpecialMenu::where('slug', $slug)->where('is_active', true)->with('meals')->firstOrFail();
        return response()->json(['success' => true, 'data' => $menu]);
    }
}
