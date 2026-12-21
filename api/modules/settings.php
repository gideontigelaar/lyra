<?php

declare(strict_types=1);

const TEMPERATURE_UNITS = ['celsius', 'fahrenheit'];
const DITOO_SWITCHES = ['ditoo_clock', 'ditoo_weather'];

function read_settings(PDO $db, int $user_id): array
{
    $stmt = $db->prepare('SELECT temperature_unit, time_zone, ditoo_clock, ditoo_weather, weather_location FROM users WHERE user_id = ?');
    $stmt->execute([$user_id]);
    $settings = $stmt->fetch();

    return [
        ...$settings,
        'ditoo_clock' => (bool) $settings['ditoo_clock'],
        'ditoo_weather' => (bool) $settings['ditoo_weather'],
        'weather_location' => $settings['weather_location'] === null ? null : json_decode($settings['weather_location'], true, 2, JSON_THROW_ON_ERROR),
    ];
}

// A place picked from a search, with where it is.
function valid_location(mixed $location): bool
{
    return is_array($location)
        && is_string($location['name'] ?? null) && $location['name'] !== '' && mb_strlen($location['name']) <= 100
        && is_string($location['region'] ?? null) && mb_strlen($location['region']) <= 200
        && is_numeric($location['latitude'] ?? null) && abs($location['latitude']) <= 90
        && is_numeric($location['longitude'] ?? null) && abs($location['longitude']) <= 180;
}

function get_settings(): never
{
    $db = get_db();
    $session = require_session($db);

    respond(200, read_settings($db, $session['user_id']));
}

function update_settings(): never
{
    require_website_origin();
    $db = get_db();
    $session = require_session($db);
    $data = read_json();

    if (array_key_exists('temperature_unit', $data) && !in_array($data['temperature_unit'], TEMPERATURE_UNITS, true)) {
        respond(400, ['error' => 'temperature_unit must be one of: ' . implode(', ', TEMPERATURE_UNITS)]);
    }

    if (array_key_exists('time_zone', $data) && $data['time_zone'] !== null && !in_array($data['time_zone'], DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true)) {
        respond(400, ['error' => 'time_zone must be an IANA time zone, or null to follow the browser']);
    }

    foreach (DITOO_SWITCHES as $key) {
        if (array_key_exists($key, $data) && !is_bool($data[$key])) {
            respond(400, ['error' => "$key must be a boolean"]);
        }
    }

    if (array_key_exists('weather_location', $data) && $data['weather_location'] !== null && !valid_location($data['weather_location'])) {
        respond(400, ['error' => 'weather_location must have a name, region, latitude and longitude, or be null']);
    }

    $current = read_settings($db, $session['user_id']);
    $settings = array_intersect_key($data, $current) + $current;
    $location = $settings['weather_location'] === null
        ? null
        : json_encode([
            'name' => $settings['weather_location']['name'],
            'region' => $settings['weather_location']['region'],
            'latitude' => (float) $settings['weather_location']['latitude'],
            'longitude' => (float) $settings['weather_location']['longitude'],
        ], JSON_UNESCAPED_UNICODE);

    $db->prepare('UPDATE users SET temperature_unit = ?, time_zone = ?, ditoo_clock = ?, ditoo_weather = ?, weather_location = ? WHERE user_id = ?')
        ->execute([$settings['temperature_unit'], $settings['time_zone'], (int) $settings['ditoo_clock'], (int) $settings['ditoo_weather'], $location, $session['user_id']]);
    respond_empty();
}

return [
    '/settings' => ['GET' => 'get_settings', 'PATCH' => 'update_settings'],
];