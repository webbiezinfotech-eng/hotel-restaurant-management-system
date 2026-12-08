<?php
class SettingsController
{
    /** Keys anyone (even the login screen) may read — branding only. */
    private const PUBLIC_KEYS = [
        'business_name', 'business_tagline', 'logo', 'brand_color', 'currency_symbol',
        'address', 'phone', 'email', 'gstin', 'website', 'footer_note', 'demo_mode',
    ];

    public function index(Request $req): void
    {
        $out = [];
        foreach (Helper::settings() as $k => $v) {
            if (str_starts_with($k, 'counter_')) continue;
            $out[$k] = $v;
        }
        Response::ok($out);
    }

    public function publicSettings(Request $req): void
    {
        $s = Helper::settings();
        $out = [];
        foreach (self::PUBLIC_KEYS as $k) $out[$k] = $s[$k] ?? null;
        $out['product'] = AppMeta::PRODUCT_KEY;
        Response::ok($out);
    }

    public function update(Request $req): void
    {
        $allowed = array_merge(self::PUBLIC_KEYS, AppMeta::SETTING_KEYS);
        $saved = 0;
        foreach ($req->all() as $k => $v) {
            if (!in_array($k, $allowed, true)) continue;
            if (is_array($v)) $v = json_encode($v, JSON_UNESCAPED_UNICODE);
            if (is_string($v) && mb_strlen($v) > 5000) Response::error("Value for $k is too long.", 422);
            if ($k === 'brand_color' && $v !== '' && !preg_match('/^#[0-9a-fA-F]{6}$/', (string) $v)) {
                Response::error('Brand colour must be a hex value like #1f6f5c.', 422);
            }
            Helper::saveSetting($k, $v ?? '');
            $saved++;
        }
        Helper::log('updated', 'Settings', null, "$saved keys");
        $this->index($req);
    }

    public function uploadLogo(Request $req): void
    {
        $f = $req->file('file');
        if (!$f) Response::error('Please choose an image.', 422);
        $path = Helper::saveImage($f, 'branding');
        Helper::saveSetting('logo', $path);
        Response::ok(['path' => $path], 'Logo updated.');
    }

    /** Generic image upload (menu items, rooms, ID proofs). */
    public function upload(Request $req): void
    {
        $f = $req->file('file');
        if (!$f) Response::error('Please choose an image.', 422);
        $folder = (string) $req->input('folder', 'misc');
        if (!in_array($folder, AppMeta::UPLOAD_FOLDERS, true)) $folder = 'misc';
        Response::ok(['path' => Helper::saveImage($f, $folder)], 'Uploaded.');
    }
}
