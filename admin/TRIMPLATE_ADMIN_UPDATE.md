# TrimPlate — Admin panel visual refresh

This is the full React admin source folder based on the uploaded TrimPlate_Admin_Source.zip. It does not include Laravel, the customer website, Flutter apps, environment files, node_modules or built output.

## Changes

- Shared green/white design system, typography, button colors, form fields, tables, loading/empty states, status badges and focus indicators.
- Responsive two-module navigation, sidebar scrolling, active links, breadcrumb labels and mobile drawer.
- Add/Edit Food Item: corrected desktop modal styling, readable primary button, responsive form, image upload preview and fallback, accessible dialog controls.
- Existing food and special menu image URLs are resolved for display against the configured API host for Laravel storage links. An unavailable image receives a placeholder; missing server-side files are not recovered.
- Refreshed login, orders, customers, categories, promotions, menus, subscriptions, delivery management, live tracking, schedules, cash, earnings, performance, payout, notifications and support pages. Existing workflows and route destinations are retained.
- Home Promotions uses the existing VITE_API_BASE_URL setting instead of a hard-coded relative API path.

## Install on Windows

1. Back up or commit existing local changes. Extract this ZIP into `C:\xampp\htdocs\trimplate_api` so its `admin` directory merges with the existing `admin` directory. Replace existing source files. Keep existing local environment files.
2. In PowerShell:

```powershell
cd C:\xampp\htdocs\trimplate_api\admin
npm ci
$env:VITE_API_BASE_URL = "https://trimplate-api-kdtj.onrender.com/api"
$env:VITE_PUBLIC_BASE = "/"
npm run build
npm run dev
```

The variables above are for the separate hosted admin at the site root. If testing in a Laravel subdirectory, retain your original VITE_PUBLIC_BASE and API settings. Do not add credentials to VITE environment variables.

3. Test with your authorized admin account. Use a test food item and check the create/edit/upload/availability flows first.
4. From the Laravel repository root, review `git status --short` and `git diff --check`, then commit only the intended admin changes and push your deployment branch. Keep the existing Render environment variables/build/publish configuration. Redeploy if auto-deploy is disabled. Use Ctrl+F5 after deployment.

No new database migrations, API routes, npm dependencies or mobile app changes are needed. Existing backend validation and OTP workflows are not modified.

## Verification

See the delivery message for the checks performed and limitations. Production build succeeded. This source still uses the original dependency tree, which raises a large bundle-size warning, and the existing project raises React lint warnings. Live production credentials/data were not used.

