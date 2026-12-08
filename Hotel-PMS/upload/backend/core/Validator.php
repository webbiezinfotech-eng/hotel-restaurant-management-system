<?php
/**
 * Validator — rule strings like "string|required|max:100", "money|min:0",
 * "enum:cash,upi,card", "date", "int|nullable", "bool", "json", "email", "phone".
 */
class Validator
{
    /**
     * Clean + validate input. Returns cleaned data (only keys present in rules).
     * $partial = true skips "required" for keys that were not sent (used on update).
     */
    public static function clean(array $input, array $rules, bool $partial = false): array
    {
        $out = [];
        $errors = [];

        foreach ($rules as $field => $ruleStr) {
            $parts = explode('|', $ruleStr);
            $type = array_shift($parts);
            $mods = [];
            foreach ($parts as $p) {
                [$k, $v] = array_pad(explode(':', $p, 2), 2, null);
                $mods[$k] = $v ?? true;
            }
            $enum = null;
            if (str_starts_with($type, 'enum:')) {
                $enum = explode(',', substr($type, 5));
                $type = 'enum';
            }
            $label = ucwords(str_replace('_', ' ', $field));
            $present = array_key_exists($field, $input);
            if ($partial && !$present) continue;

            $v = $present ? $input[$field] : null;
            if (is_string($v)) $v = trim($v);
            $empty = $v === null || $v === '' || (is_array($v) && !$v && $type !== 'json');

            if ($empty) {
                if (isset($mods['required'])) { $errors[$field] = "$label is required."; continue; }
                if ($present || !$partial) {
                    $out[$field] = match ($type) {
                        'bool' => 0,
                        'money', 'number' => isset($mods['nullable']) ? null : 0,
                        'int' => isset($mods['nullable']) || !isset($mods['zero']) ? null : 0,
                        'enum' => $enum[0] ?? null,
                        'json' => '[]',
                        default => null,
                    };
                    if ($type === 'int' && isset($mods['zero'])) $out[$field] = 0;
                }
                continue;
            }

            switch ($type) {
                case 'int':
                    if (!is_numeric($v)) { $errors[$field] = "$label must be a number."; continue 2; }
                    $v = (int) $v;
                    break;
                case 'money':
                case 'number':
                    if (!is_numeric($v)) { $errors[$field] = "$label must be a number."; continue 2; }
                    $v = round((float) $v, $type === 'money' ? 2 : 3);
                    break;
                case 'bool':
                    $v = in_array($v, [true, 1, '1', 'true', 'yes', 'on'], true) ? 1 : 0;
                    break;
                case 'date':
                    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $v)) { $errors[$field] = "$label must be a valid date."; continue 2; }
                    break;
                case 'datetime':
                    $v = str_replace('T', ' ', (string) $v);
                    if (strlen($v) === 16) $v .= ':00';
                    if (!preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $v)) { $errors[$field] = "$label must be a valid date & time."; continue 2; }
                    break;
                case 'time':
                    if (!preg_match('/^\d{2}:\d{2}(:\d{2})?$/', (string) $v)) { $errors[$field] = "$label must be a valid time."; continue 2; }
                    if (strlen($v) === 5) $v .= ':00';
                    break;
                case 'enum':
                    if (!in_array((string) $v, $enum, true)) { $errors[$field] = "$label has an invalid value."; continue 2; }
                    break;
                case 'json':
                    $v = is_string($v) ? $v : json_encode($v, JSON_UNESCAPED_UNICODE);
                    break;
                case 'email':
                    if (!filter_var($v, FILTER_VALIDATE_EMAIL)) { $errors[$field] = "$label must be a valid email."; continue 2; }
                    break;
                case 'phone':
                    $v = preg_replace('/[^\d+]/', '', (string) $v);
                    if (strlen($v) < 7 || strlen($v) > 15) { $errors[$field] = "$label must be a valid phone number."; continue 2; }
                    break;
                default: // string, text
                    $v = is_scalar($v) ? (string) $v : json_encode($v);
            }

            if (isset($mods['max'])) {
                if (in_array($type, ['int', 'money', 'number'], true) && $v > (float) $mods['max']) $errors[$field] = "$label must be at most {$mods['max']}.";
                elseif (in_array($type, ['string', 'text', 'email'], true) && mb_strlen($v) > (int) $mods['max']) $errors[$field] = "$label must be at most {$mods['max']} characters.";
            }
            if (isset($mods['min']) && in_array($type, ['int', 'money', 'number'], true) && $v < (float) $mods['min']) {
                $errors[$field] = "$label must be at least {$mods['min']}.";
            }
            $out[$field] = $v;
        }

        if ($errors) Response::error(reset($errors), 422, $errors);
        return $out;
    }
}
