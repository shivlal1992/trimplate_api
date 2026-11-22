<?php
// Run from Laravel project root: php artisan tinker --execute="require 'database/seed_special_menus.php';"
use App\Models\SpecialMenu;
$defaults = [
 ['diet','Diet Menu','Lose Weight\nStay Healthy!','#6B982A', [
  ['Breakfast','Oats & Fruits','Oats, Milk, Banana, Chia Seeds'],
  ['Lunch','Brown Rice & Grilled Chicken','Brown Rice, Chicken, Salad'],
  ['Snacks','Sprouts Chaat','Sprouts, Vegetables, Lemon'],
  ['Dinner','Vegetable Soup & Roti','Fresh Vegetable Soup and 2 Roti']]],
 ['gym','Gym Menu','High Protein\nBuild Muscle.\nStay Strong!','#172A1D', [
  ['Breakfast','Egg White Omelette','6 Egg Whites, Banana, Peanut Butter'],
  ['Lunch','Chicken Breast & Rice','Brown Rice, Chicken Breast, Veggies'],
  ['Snacks','Protein Shake','Protein Shake, Nuts'],
  ['Dinner','Grilled Fish','Grilled Fish, Steamed Vegetables']]],
 ['sugar','Sugar Control','Eat Balanced\nStay Healthy!','#267C68', [
  ['Breakfast','Vegetable Oats','Oats with Vegetables'],
  ['Lunch','Whole Wheat Roti','Roti, Dal, Vegetables'],
  ['Snacks','Roasted Chana','Roasted Chana and Salad'],
  ['Dinner','Vegetable Soup','Soup, Roti and Vegetables']]],
 ['tiffin','Tiffin Menu','Fresh Homemade Food\nDelivered Daily!','#BA7928', [
  ['Breakfast','Poha','Fresh Poha and Fruit'],
  ['Lunch','Homestyle Thali','Rice, Dal, Sabzi, Roti'],
  ['Snacks','Healthy Sandwich','Vegetable Sandwich'],
  ['Dinner','Roti & Sabzi','Roti, Seasonal Sabzi, Dal']]],
];
foreach ($defaults as $i => [$slug,$name,$heading,$color,$meals]) {
 $menu = SpecialMenu::firstOrCreate(['slug'=>$slug], ['name'=>$name,'heading'=>str_replace('\\n',"\n",$heading),'banner_color'=>$color,'sort_order'=>$i+1,'is_active'=>true]);
 foreach ($meals as $j => [$category,$mealName,$description]) {
  $menu->meals()->firstOrCreate(['category'=>$category,'name'=>$mealName], ['description'=>$description,'sort_order'=>$j+1]);
 }
}
