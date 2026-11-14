<?php

declare(strict_types=1);

const MIN_INTERVAL = 60;
const MAX_INTERVAL = 86400;

function find_sensor(PDO $db, string $id): array
{
    $stmt = $db->prepare('SELECT sensor_id, name, address, decoder, device_id FROM sensors WHERE sensor_id = ?');
    $stmt->execute([ctype_digit($id) ? $id : 0]);

    return $stmt->fetch() ?: respond(404, ['error' => 'not found']);
}

function read_device_id(PDO $db, mixed $value): ?int
{
    if ($value === null) {
        return null;
    }

    $stmt = $db->prepare('SELECT device_id FROM devices WHERE device_id = ?');
    $stmt->execute([is_int($value) ? $value : 0]);

    return $stmt->fetchColumn() ?: respond(400, ['error' => 'unknown source']);
}

function list_sensors(): never
{
    $db = get_db();
    require_session($db);

    // Each value's latest reading, and the one from about an hour before it, so the website can show which way it's going.
    $latest = [];
    $stmt = $db->query(
        'SELECT r.sensor_id, r.metric_id, r.value, r.measured_at,
                (SELECT e.value FROM readings e
                 WHERE e.sensor_id = r.sensor_id AND e.metric_id = r.metric_id
                   AND e.measured_at <= r.measured_at - INTERVAL 1 HOUR AND e.measured_at > r.measured_at - INTERVAL 2 HOUR
                 ORDER BY e.measured_at DESC
                 LIMIT 1) AS hour_before
         FROM (SELECT sensor_id, metric_id, MAX(measured_at) AS measured_at FROM readings GROUP BY sensor_id, metric_id) l
         JOIN readings r USING (sensor_id, metric_id, measured_at)'
    );

    foreach ($stmt as $row) {
        $latest[$row['sensor_id']][$row['metric_id']] = ['value' => $row['value'], 'measured_at' => iso_time($row['measured_at']), 'hour_before' => $row['hour_before']];
    }

    $metrics = [];
    $stmt = $db->query(
        'SELECT sm.sensor_id, sm.metric_id, m.name, m.unit, sm.report_interval, sm.is_active
         FROM sensor_metrics sm
         JOIN metrics m USING (metric_id)
         ORDER BY sm.metric_id'
    );

    foreach ($stmt as $row) {
        $metrics[$row['sensor_id']][] = [
            'name' => $row['name'],
            'unit' => $row['unit'],
            'interval' => $row['report_interval'],
            'active' => (bool) $row['is_active'],
            'latest' => $latest[$row['sensor_id']][$row['metric_id']] ?? null,
        ];
    }

    $batteries = battery_days_left($db);
    $sinks = [];

    foreach ($db->query('SELECT sensor_id, sink FROM sensor_sinks ORDER BY sink') as $row) {
        $sinks[$row['sensor_id']][] = $row['sink'];
    }

    $sensors = [];

    foreach ($db->query('SELECT sensor_id, name, address, decoder, device_id FROM sensors ORDER BY name') as $row) {
        $sensors[] = [
            'id' => $row['sensor_id'],
            'name' => $row['name'],
            'address' => $row['address'],
            'decoder' => $row['decoder'],
            'device' => $row['device_id'],
            'metrics' => $metrics[$row['sensor_id']] ?? [],
            'sinks' => $sinks[$row['sensor_id']] ?? [],
            'battery_days_left' => $batteries[$row['sensor_id']] ?? null,
        ];
    }

    respond(200, ['sensors' => $sensors]);
}

// How many days each battery has left at the rate it dropped, from its daily levels of the last 90 days.
function battery_days_left(PDO $db): array
{
    $levels = [];
    $stmt = $db->query(
        "SELECT r.sensor_id, DATEDIFF(r.measured_at, CURRENT_TIMESTAMP) AS day, AVG(r.value) AS level
         FROM metrics m
         JOIN sensor_metrics sm USING (metric_id)
         JOIN readings r ON r.sensor_id = sm.sensor_id AND r.metric_id = sm.metric_id AND r.measured_at > CURRENT_TIMESTAMP - INTERVAL 90 DAY
         WHERE m.name = 'battery' AND sm.is_active = 1
         GROUP BY r.sensor_id, day
         ORDER BY r.sensor_id, day"
    );

    foreach ($stmt as $row) {
        $levels[$row['sensor_id']][] = [(int) $row['day'], (float) $row['level']];
    }

    return array_filter(array_map('days_left', $levels), fn (?int $days) => $days !== null);
}

// A straight line through the daily levels since the battery was last replaced, where it jumped up 10 points or more.
// It takes a week of levels that dropped at least 2 points to tell, and more than 5 years left isn't dropping really.
function days_left(array $levels): ?int
{
    $start = 0;

    foreach ($levels as $i => [, $level]) {
        if ($i > 0 && $level - $levels[$i - 1][1] >= 10) {
            $start = $i;
        }
    }

    $levels = array_slice($levels, $start);
    $count = count($levels);
    $span = $count ? end($levels)[0] - $levels[0][0] : 0;

    if ($count < 3 || $span < 7) {
        return null;
    }

    $mean_day = array_sum(array_column($levels, 0)) / $count;
    $mean_level = array_sum(array_column($levels, 1)) / $count;
    $covariance = 0.0;
    $variance = 0.0;

    foreach ($levels as [$day, $level]) {
        $covariance += ($day - $mean_day) * ($level - $mean_level);
        $variance += ($day - $mean_day) ** 2;
    }

    $slope = $covariance / $variance;

    if ($slope * $span > -2) {
        return null;
    }

    $days = end($levels)[1] / -$slope;

    return $days > 5 * 365 ? null : (int) round(max(0, $days));
}

function create_sensor(): never
{
    require_website_origin();
    $db = get_db();
    require_session($db);
    $data = read_json();

    $name = read_name($data['name'] ?? null);
    $address = is_string($data['address'] ?? null) ? strtoupper($data['address']) : '';
    $decoder = $data['decoder'] ?? null;

    if (!preg_match(MAC_PATTERN, $address)) {
        respond(400, ['error' => 'address must be a MAC address like A4:C1:38:00:00:00']);
    }

    if (!in_array($decoder, plugin_names('decoders'), true)) {
        respond(400, ['error' => 'unknown decoder']);
    }

    $device_id = read_device_id($db, $data['device'] ?? null);

    $db->beginTransaction();
    on_duplicate(
        fn() => $db->prepare('INSERT INTO sensors (device_id, address, name, decoder) VALUES (?, ?, ?, ?)')->execute([$device_id, $address, $name, $decoder]),
        'a sensor with this name or address already exists',
    );
    $id = (int) $db->lastInsertId();
    $db->prepare("INSERT INTO sensor_sinks (sensor_id, sink) VALUES (?, 'lyra')")->execute([$id]);
    $db->commit();

    respond(201, ['id' => $id]);
}

function update_sensor(string $id): never
{
    require_website_origin();
    $db = get_db();
    require_session($db);
    $sensor = find_sensor($db, $id);
    $data = read_json();
    $db->beginTransaction();

    if (array_key_exists('name', $data)) {
        $name = read_name($data['name']);
        on_duplicate(fn() => $db->prepare('UPDATE sensors SET name = ? WHERE sensor_id = ?')->execute([$name, $sensor['sensor_id']]), 'a sensor with this name already exists');
    }

    if (array_key_exists('device', $data)) {
        $db->prepare('UPDATE sensors SET device_id = ? WHERE sensor_id = ?')->execute([read_device_id($db, $data['device']), $sensor['sensor_id']]);
    }

    if (array_key_exists('metrics', $data)) {
        if (!is_array($data['metrics']) || array_is_list($data['metrics'])) {
            respond(400, ['error' => 'metrics must map metric names to changes']);
        }

        $find = $db->prepare('SELECT metric_id FROM sensor_metrics JOIN metrics USING (metric_id) WHERE sensor_id = ? AND name = ?');

        foreach ($data['metrics'] as $metric => $change) {
            $find->execute([$sensor['sensor_id'], $metric]);
            $metric_id = $find->fetchColumn() ?: respond(400, ['error' => "unknown metric: $metric"]);
            $interval = $change['interval'] ?? null;
            $active = $change['active'] ?? null;

            if (!is_array($change) || ($interval !== null && (!is_int($interval) || $interval < MIN_INTERVAL || $interval > MAX_INTERVAL)) || ($active !== null && !is_bool($active))) {
                respond(400, ['error' => 'interval must be ' . MIN_INTERVAL . ' to ' . MAX_INTERVAL . ' seconds and active a boolean']);
            }

            $db->prepare('UPDATE sensor_metrics SET report_interval = COALESCE(?, report_interval), is_active = COALESCE(?, is_active) WHERE sensor_id = ? AND metric_id = ?')
                ->execute([$interval, $active === null ? null : (int) $active, $sensor['sensor_id'], $metric_id]);
        }
    }

    if (array_key_exists('sinks', $data)) {
        $sinks = $data['sinks'];

        if (!is_array($sinks) || !array_is_list($sinks) || array_diff($sinks, plugin_names('sinks')) !== [] || count(array_unique($sinks)) !== count($sinks)) {
            respond(400, ['error' => 'sinks must be a list of: ' . implode(', ', plugin_names('sinks'))]);
        }

        $db->prepare('DELETE FROM sensor_sinks WHERE sensor_id = ?')->execute([$sensor['sensor_id']]);
        $insert = $db->prepare('INSERT INTO sensor_sinks (sensor_id, sink) VALUES (?, ?)');

        foreach ($sinks as $sink) {
            $insert->execute([$sensor['sensor_id'], $sink]);
        }
    }

    $db->commit();
    respond_empty();
}

function delete_sensor(string $id): never
{
    require_website_origin();
    $db = get_db();
    require_session($db);
    $sensor = find_sensor($db, $id);

    $db->prepare('DELETE FROM sensors WHERE sensor_id = ?')->execute([$sensor['sensor_id']]);
    respond_empty();
}

function list_decoders(): never
{
    require_session(get_db());
    respond(200, ['decoders' => plugin_list('decoders')]);
}

function list_sinks(): never
{
    require_session(get_db());
    respond(200, ['sinks' => plugin_list('sinks')]);
}

return [
    '/sensors' => ['GET' => 'list_sensors', 'POST' => 'create_sensor'],
    '/sensors/{id}' => ['PATCH' => 'update_sensor', 'DELETE' => 'delete_sensor'],
    '/decoders' => ['GET' => 'list_decoders'],
    '/sinks' => ['GET' => 'list_sinks'],
];