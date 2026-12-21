<?php

declare(strict_types=1);

const MAX_DRAWINGS = 100;
const MAX_FRAMES = 60;
const MAX_DRAWING_BYTES = 131072;
// 256 pixels as rrggbb, row by row from the top left.
const FRAME_PATTERN = '/^[0-9a-f]{1536}$/D';
const SLOT_COUNT = 3;

function find_drawing(PDO $db, int $user_id, string $id): array
{
    $stmt = $db->prepare('SELECT drawing_id FROM drawings WHERE drawing_id = ? AND user_id = ?');
    $stmt->execute([ctype_digit($id) ? $id : 0, $user_id]);

    return $stmt->fetch() ?: respond(404, ['error' => 'not found']);
}

function read_frames(mixed $frames): string
{
    if (!is_array($frames) || !array_is_list($frames) || $frames === [] || count($frames) > MAX_FRAMES) {
        respond(400, ['error' => 'frames must be a list of 1 to ' . MAX_FRAMES . ' frames']);
    }

    foreach ($frames as $frame) {
        if (!is_string($frame) || !preg_match(FRAME_PATTERN, $frame)) {
            respond(400, ['error' => 'every frame must be 256 pixels as rrggbb']);
        }
    }

    return json_encode($frames);
}

function read_frame_ms(mixed $value): int
{
    if (!is_int($value) || $value < 20 || $value > 5000) {
        respond(400, ['error' => 'frame_ms must be between 20 and 5000']);
    }

    return $value;
}

function list_drawings(): never
{
    $db = get_db();
    $session = require_session($db);

    $stmt = $db->prepare('SELECT drawing_id, name, frames, frame_ms, slot FROM drawings WHERE user_id = ? ORDER BY name, drawing_id');
    $stmt->execute([$session['user_id']]);
    $drawings = [];

    foreach ($stmt as $row) {
        $drawings[] = [
            'id' => $row['drawing_id'],
            'name' => $row['name'],
            'frames' => json_decode($row['frames'], true, 2, JSON_THROW_ON_ERROR),
            'frame_ms' => $row['frame_ms'],
            'slot' => $row['slot'],
        ];
    }

    respond(200, ['drawings' => $drawings]);
}

function create_drawing(): never
{
    require_website_origin();
    $db = get_db();
    $session = require_session($db);
    $data = read_json(MAX_DRAWING_BYTES);
    $name = read_name($data['name'] ?? null);
    $frames = read_frames($data['frames'] ?? null);
    $frame_ms = read_frame_ms($data['frame_ms'] ?? null);

    $stmt = $db->prepare('SELECT COUNT(*) FROM drawings WHERE user_id = ?');
    $stmt->execute([$session['user_id']]);

    if ($stmt->fetchColumn() >= MAX_DRAWINGS) {
        respond(409, ['error' => 'you can keep at most ' . MAX_DRAWINGS . ' drawings']);
    }

    $db->prepare('INSERT INTO drawings (user_id, name, frames, frame_ms) VALUES (?, ?, ?, ?)')->execute([$session['user_id'], $name, $frames, $frame_ms]);

    respond(201, ['id' => (int) $db->lastInsertId()]);
}

function update_drawing(string $id): never
{
    require_website_origin();
    $db = get_db();
    $session = require_session($db);
    $drawing = find_drawing($db, $session['user_id'], $id);
    $data = read_json(MAX_DRAWING_BYTES);

    $name = array_key_exists('name', $data) ? read_name($data['name']) : null;
    $frames = array_key_exists('frames', $data) ? read_frames($data['frames']) : null;
    $frame_ms = array_key_exists('frame_ms', $data) ? read_frame_ms($data['frame_ms']) : null;
    $slot = $data['slot'] ?? null;

    if (array_key_exists('slot', $data) && $slot !== null && (!is_int($slot) || $slot < 0 || $slot >= SLOT_COUNT)) {
        respond(400, ['error' => 'slot must be 0 to ' . (SLOT_COUNT - 1) . ', or null']);
    }

    $db->beginTransaction();

    // A slot on the speaker holds one drawing, so the one that was there leaves it.
    if (array_key_exists('slot', $data)) {
        if ($slot !== null) {
            $db->prepare('UPDATE drawings SET slot = NULL WHERE user_id = ? AND slot = ?')->execute([$session['user_id'], $slot]);
        }

        $db->prepare('UPDATE drawings SET slot = ? WHERE drawing_id = ?')->execute([$slot, $drawing['drawing_id']]);
    }

    if ($name !== null || $frames !== null || $frame_ms !== null) {
        $db->prepare('UPDATE drawings SET name = COALESCE(?, name), frames = COALESCE(?, frames), frame_ms = COALESCE(?, frame_ms) WHERE drawing_id = ?')
            ->execute([$name, $frames, $frame_ms, $drawing['drawing_id']]);
    }

    $db->commit();
    respond_empty();
}

function delete_drawing(string $id): never
{
    require_website_origin();
    $db = get_db();
    $session = require_session($db);
    $drawing = find_drawing($db, $session['user_id'], $id);

    $db->prepare('DELETE FROM drawings WHERE drawing_id = ?')->execute([$drawing['drawing_id']]);
    respond_empty();
}

return [
    '/drawings' => ['GET' => 'list_drawings', 'POST' => 'create_drawing'],
    '/drawings/{id}' => ['PATCH' => 'update_drawing', 'DELETE' => 'delete_drawing'],
];