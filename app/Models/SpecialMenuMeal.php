<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SpecialMenuMeal extends Model {
    protected $fillable = ['special_menu_id', 'category', 'name', 'description', 'image_url', 'sort_order'];
    protected $casts = ['sort_order' => 'integer'];
    public function specialMenu(): BelongsTo { return $this->belongsTo(SpecialMenu::class); }
}
