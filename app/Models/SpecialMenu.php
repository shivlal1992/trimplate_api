<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SpecialMenu extends Model {
    protected $fillable = ['slug', 'name', 'heading', 'description', 'image_url', 'banner_color', 'sort_order', 'is_active'];
    protected $casts = ['is_active' => 'boolean', 'sort_order' => 'integer'];
    public function meals(): HasMany { return $this->hasMany(SpecialMenuMeal::class)->orderBy('sort_order')->orderBy('id'); }
}
