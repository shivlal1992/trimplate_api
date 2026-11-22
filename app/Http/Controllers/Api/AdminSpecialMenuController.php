<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SpecialMenu;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class AdminSpecialMenuController extends Controller {
    public function index(): JsonResponse {
        return response()->json(['success' => true, 'data' => SpecialMenu::with('meals')->orderBy('sort_order')->orderBy('id')->get()]);
    }
    public function show(SpecialMenu $specialMenu): JsonResponse {
        return response()->json(['success' => true, 'data' => $specialMenu->load('meals')]);
    }
    private function validated(Request $request, ?SpecialMenu $menu = null): array {
        return $request->validate([
            'slug' => ['required', 'string', 'max:80', 'regex:/^[a-z0-9-]+$/', Rule::unique('special_menus', 'slug')->ignore($menu?->id)],
            'name' => ['required', 'string', 'max:150'],
            'heading' => ['nullable', 'string', 'max:1000'],
            'description' => ['nullable', 'string', 'max:3000'],
            'image_url' => ['nullable', 'url', 'max:2048'],
            'banner_color' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'sort_order' => ['required', 'integer', 'min:0'],
            'is_active' => ['required', 'boolean'],
        ]);
    }
    public function store(Request $request): JsonResponse {
        $menu = SpecialMenu::create($this->validated($request));
        return response()->json(['success' => true, 'data' => $menu, 'message' => 'Menu created'], 201);
    }
    public function update(Request $request, SpecialMenu $specialMenu): JsonResponse {
        $specialMenu->update($this->validated($request, $specialMenu));
        return response()->json(['success' => true, 'data' => $specialMenu->fresh('meals'), 'message' => 'Menu updated']);
    }
    public function destroy(SpecialMenu $specialMenu): JsonResponse {
        $specialMenu->delete();
        return response()->json(['success' => true, 'message' => 'Menu deleted']);
    }
    public function uploadImage(Request $request): JsonResponse {
        $request->validate(['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048']]);
        $path = $request->file('image')->store('special-menus', 'public');
        return response()->json(['success' => true, 'data' => ['image_url' => url(Storage::url($path))]]);
    }
}
