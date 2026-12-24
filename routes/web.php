<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->file(
        public_path('customer-site/index.html')
    );
});
