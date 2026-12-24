<?php

return [
    'api_key' => env('TWOFACTOR_API_KEY', ''),
    // Blank = the account's default login OTP template.
    'login_template' => env('TWOFACTOR_LOGIN_TEMPLATE', ''),
    // Delivery must use a separate approved proof-of-delivery template.
    'delivery_template' => env('TWOFACTOR_DELIVERY_TEMPLATE', ''),
];
