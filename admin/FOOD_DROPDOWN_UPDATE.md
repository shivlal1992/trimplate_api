# TrimPlate Admin — Category and Menu Type dropdowns

Apply on top of TrimPlate_Admin_Professional (the previous admin redesign). Extract into C:\xampp\htdocs\trimplate_api with Replace enabled. Only the food item page and its new helpers/styles/tests are included.

## Changes
- Category select includes saved master categories (/api/admin/categories), categories already used in food items (/api/admin/food-categories), and original suggested categories.
- Menu Type includes saved special menu names and exact slugs (/api/admin/special-menus), standard menu types and legacy types on the current food list.
- The Add and Edit Food Item form has "+ Create new category" and "+ Create new menu type".
- The create controls use existing POST admin categories and special menus routes. Successfully created options are immediately selected and remain available after refresh.
- Menu Type creation saves a hidden draft in Special Menus. This prevents incomplete banners/sample meals from being published. Enable it in Special Menus when ready. It is selectable in admin immediately. Menu slug generated from its name.
- Duplicate matching, cancel, API errors and loading/retry UI. No new package or database migration.
- Existing food-item payload, upload flow, authentication and routes are retained.

## Install
PowerShell:
```powershell
cd C:\xampp\htdocs\trimplate_api
Expand-Archive -Path "$env:USERPROFILE\Downloads\TrimPlate_Admin_Dropdown_Update.zip" -DestinationPath "." -Force
cd admin
node --test tests/foodDropdownOptions.test.mjs
npm run build
cd ..
git status --short
git diff --check
git add admin/src/pages/FoodItems.jsx admin/src/pages/foodDropdownOptions.mjs admin/src/pages/FoodDropdowns.css admin/src/components/FoodOptionSelect.jsx admin/tests/foodDropdownOptions.test.mjs admin/FOOD_DROPDOWN_UPDATE.md
git commit -m "Connect category and menu type dropdowns with inline creation"
git push origin main
```
Retain the existing Vite/Render configuration. Deploy as usual.

## Verification and limits
The production Vite build and five helper tests passed. Desktop/mobile tests with mocked Laravel APIs verified saved options with no matching foods, create/select, duplicate prevention, food save/edit, reload, and cancel; no production database writes were performed. Existing lint and large bundle warnings remain.

This is an admin-only patch. Custom category/menu type filtering on the customer website and Flutter app is not changed. The older backend/public food listing and customer navigation may use fixed allowed filters; extending those is a separate update if needed.
