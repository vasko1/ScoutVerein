<?php
declare(strict_types=1);

/**
 * Only public sports data and the scores of canonical matches may be written
 * here. IDs, ownership, permissions, versions and media live outside these rules.
 */
function normalizeTournament(array $v): array
{
    return CupPilotRules::normalize($v);
}

final class CupPilotRules
{
    private const SPORTS = ['Fußball', 'Futsal', 'Handball', 'Basketball', 'Volleyball', 'Sonstiges'];
    private const ROUNDS = [32 => 'Sechzehntelfinale', 16 => 'Achtelfinale', 8 => 'Viertelfinale', 4 => 'Halbfinale', 2 => 'Finale'];

    private static function number(mixed $v): bool
    {
        return is_int($v) || (is_float($v) && is_finite($v));
    }

    private static function integer(mixed $v, int $min, int $max, string $key): int
    {
        if (!self::number($v) || $v < $min || $v > $max || (int)$v != $v) {
            throw new InvalidArgumentException("Ungültige Angabe für $key.");
        }
        return (int)$v;
    }

    private static function text(mixed $v, int $limit, string $key, bool $required = false): string
    {
        if (!is_string($v) || strlen($v) > 4 * $limit || !preg_match('//u', $v)
            || preg_match('/[\x00-\x1f\x7f]/', $v)
            // JavaScript measures input limits in UTF-16 code units.
            || preg_match_all('/./us', $v) + preg_match_all('/[\x{10000}-\x{10FFFF}]/u', $v) > $limit) {
            throw new InvalidArgumentException("Ungültige Angabe für $key.");
        }
        $v = preg_replace('/^[\p{Z}\x{FEFF}]+|[\p{Z}\x{FEFF}]+$/u', '', $v);
        if ($required && $v === '') {
            throw new InvalidArgumentException("Bitte $key eingeben.");
        }
        return $v;
    }

    private static function isList(mixed $data, int $length): bool
    {
        return is_array($data) && count($data) === $length && array_is_list($data);
    }

    public static function normalize(array $v): array
    {
        $mode = $v['mode'] ?? null;
        $sport = $v['sport'] ?? null;
        $bronze = $v['bronze'] ?? null;
        if (!in_array($mode, ['groups', 'group', 'league', 'ko', 'split'], true) || !in_array($sport, self::SPORTS, true) || !is_bool($bronze)) {
            throw new InvalidArgumentException('Ungültige Sportart oder Turnierform.');
        }
        $name = self::text($v['name'] ?? null, 65, 'Turniername', true);
        $place = self::text($v['place'] ?? null, 80, 'Spielort');
        $published = ($v['published'] ?? false) === true;
        $city = self::text($v['city'] ?? '', 70, 'Ort', $published);
        $zip = $v['zip'] ?? '';
        if (!is_string($zip) || (($zip !== '' || $published) && !preg_match('/^[0-9]{4,5}$/D', $zip))) {
            throw new InvalidArgumentException('Bitte eine vier- oder fünfstellige Postleitzahl eingeben.');
        }
        $time = $v['time'] ?? null;
        $date = $v['date'] ?? null;
        if (!is_string($time) || !preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D', $time)
            || !is_string($date) || !preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D', $date, $parts)
            || !checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1])) {
            throw new InvalidArgumentException('Ungültiges Datum oder ungültige Startzeit.');
        }
        $count = self::integer($v['count'] ?? null, 2, 32, 'Anzahl der Teams');
        $fields = self::integer($v['fields'] ?? null, 1, 16, 'Anzahl der Plätze');
        $duration = self::integer($v['duration'] ?? null, 1, 180, 'Spielzeit');
        $pause = self::integer($v['pause'] ?? null, 0, 120, 'Pause');
        $groups = self::integer($v['groups'] ?? null, 2, 8, 'Anzahl der Gruppen');
        if (!in_array($groups, [2, 4, 8], true)
            || (in_array($mode, ['groups', 'group'], true) && 2 * $groups > $count)
            || ($mode === 'split' && ($groups !== 2 || $count % 4 !== 0))) {
            throw new InvalidArgumentException('Ungültige Gruppenanzahl. Jede Gruppe braucht mindestens zwei Teams.');
        }
        $cup = compact('name', 'place', 'city', 'zip', 'published', 'date', 'time', 'sport', 'mode', 'count', 'fields', 'duration', 'pause', 'groups');
        if ($mode === 'groups') {
            $size = self::integer(array_key_exists('knockoutSize', $v) ? $v['knockoutSize'] : 2 * $groups, $groups, min(16, $count), 'Finalrunde');
            if (!in_array($size, [2, 4, 8, 16], true)) {
                throw new InvalidArgumentException('Die Finalrunde braucht 2, 4, 8 oder 16 Teams.');
            }
            $cup['knockoutSize'] = $size;
        }
        if (!self::isList($v['teams'] ?? null, $count) || !self::isList($v['badges'] ?? null, $count)) {
            throw new InvalidArgumentException('Teamanzahl und Teamliste stimmen nicht überein.');
        }
        $teams = $badges = [];
        foreach ($v['teams'] as $i => $value) {
            $team = self::text($value, 38, 'Teamname', true);
            foreach ($teams as $other) {
                if (preg_match('/^' . preg_quote($other, '/') . '$/iuD', $team)) {
                    throw new InvalidArgumentException('Bitte jeden Teamnamen nur einmal verwenden.');
                }
            }
            $teams[] = $team;
            $badges[] = self::integer($v['badges'][$i], -1, 7, 'Teamwappen');
        }
        $cup += compact('bronze', 'teams', 'badges');
        $cup['games'] = self::applyScores($cup, self::schedule($cup), $v['games'] ?? null);
        return $cup;
    }

    /** Circle method with one bye for an odd number of teams. */
    private static function robin(array $teams): array
    {
        if (count($teams) % 2 !== 0) {
            $teams[] = null;
        }
        $n = count($teams);
        $rounds = [];
        for ($round = 0; $round < $n - 1; ++$round) {
            $pairs = [];
            for ($i = 0; $i < $n / 2; ++$i) {
                $a = $teams[$i];
                $b = $teams[$n - 1 - $i];
                if ($a !== null && $b !== null) {
                    $pairs[] = [$a, $b];
                }
            }
            $last = array_pop($teams);
            array_splice($teams, 1, 0, [$last]);
            $rounds[] = $pairs;
        }
        return $rounds;
    }

    private static function seeds(array $cup, array $keys): array
    {
        if ($cup['mode'] === 'ko') {
            return range(0, $cup['count'] - 1);
        }
        $top = intdiv($cup['knockoutSize'], $cup['groups']);
        if ($top === 1) {
            return array_map(static fn(string $g): string => $g . '1', $keys);
        }
        $ranks = [2 => [1], 4 => [1, 2], 8 => [1, 4, 2, 3]][$top];
        $seeds = [];
        foreach ([0, 1] as $half) {
            foreach ($ranks as $rank) {
                for ($i = 0; $i < count($keys); $i += 2) {
                    $swap = ($half + $rank - 1) % 2;
                    $seeds[] = $keys[$i + $swap] . $rank;
                    $seeds[] = $keys[$i + 1 - $swap] . ($top + 1 - $rank);
                }
            }
        }
        return $seeds;
    }

    private static function schedule(array $cup): array
    {
        $n = $cup['count'];
        $fields = $cup['fields'];
        $games = [];
        $slot = 0;
        $append = static function (array $rows) use (&$games, &$slot, $fields): void {
            foreach ($rows as $j => $row) {
                $games[] = [
                    'id' => count($games), 'a' => $row[0], 'b' => $row[1], 'g' => $row[2],
                    'round' => $row[3] ?? 0, 'slot' => $slot + intdiv($j, $fields), 'field' => 1 + $j % $fields,
                    'status' => 0, 'score' => [0, 0], 'elapsed' => 0, 'start' => 0,
                ];
            }
            $slot += intdiv(count($rows) + $fields - 1, $fields);
        };
        $pools = [];
        if ($cup['mode'] !== 'ko') {
            $num = in_array($cup['mode'], ['groups', 'group'], true) ? $cup['groups'] : ($cup['mode'] === 'split' ? 2 : 1);
            $offset = 0;
            for ($i = 0; $i < $num; ++$i) {
                $len = intdiv($n, $num) + (int)($i < $n % $num);
                $key = $num === 1 ? 'Liga' : chr(65 + $i);
                $pools[$key] = self::robin(range($offset, $offset + $len - 1));
                $offset += $len;
            }
            $rounds = max(array_map('count', $pools));
            for ($r = 0; $r < $rounds; ++$r) {
                $rows = [];
                for ($j = 0; $j < $n / 2; ++$j) {
                    foreach ($pools as $key => $pool) {
                        if (isset($pool[$r][$j])) {
                            $rows[] = [...$pool[$r][$j], $key];
                        }
                    }
                }
                $append($rows);
            }
        }
        if (in_array($cup['mode'], ['league', 'group'], true)) {
            return $games;
        }
        if ($cup['mode'] === 'split') {
            $half = intdiv($n, 4);
            $second = [];
            foreach ([0 => 'C', 1 => 'D'] as $part => $key) {
                $refs = [];
                for ($rank = $part * $half + 1; $rank <= ($part + 1) * $half; ++$rank) {
                    $refs[] = 'A' . $rank;
                    $refs[] = 'B' . $rank;
                }
                $second[$key] = self::robin($refs);
            }
            $rounds = max(array_map('count', $second));
            for ($r = 0; $r < $rounds; ++$r) {
                $rows = [];
                for ($j = 0; $j < $n / 2; ++$j) {
                    foreach ($second as $key => $pool) {
                        if (isset($pool[$r][$j])) {
                            $rows[] = [...$pool[$r][$j], $key];
                        }
                    }
                }
                $append($rows);
            }
            return $games;
        }
        $seeds = self::seeds($cup, array_keys($pools));
        $size = 2;
        while ($size < count($seeds)) {
            $size *= 2;
        }
        for (; $size > 1; $size = intdiv($size, 2)) {
            $rows = $next = [];
            $byes = $size - count($seeds);
            $pairs = intdiv($size, 2);
            if ($size === 2 && $cup['bronze']) {
                if (($cup['knockoutSize'] ?? null) === 2) {
                    $rows[] = ['A2', 'B2', 'Spiel um Platz 3', 3];
                } elseif (is_string($seeds[0]) && is_string($seeds[1])) {
                    $rows[] = ['L' . substr($seeds[0], 1), 'L' . substr($seeds[1], 1), 'Spiel um Platz 3', 3];
                }
            }
            $c = 0;
            for ($i = 0; $i < $pairs; ++$i) {
                if (intdiv(($i + 1) * $byes, $pairs) > intdiv($i * $byes, $pairs)) {
                    $next[] = $seeds[$c++];
                } else {
                    $next[] = 'W' . (count($games) + count($rows));
                    $rows[] = [$seeds[$c++], $seeds[$c++], self::ROUNDS[$size], $size];
                }
            }
            $append($rows);
            $seeds = $next;
        }
        return $games;
    }

    /** Only completed groups yield seeds. Ties use goal difference, goals scored and input order. */
    private static function standings(array $games): array
    {
        $tables = $pending = $results = [];
        foreach ($games as $m) {
            if ($m['round'] !== 0) {
                break;
            }
            $g = $m['g'];
            if ($m['status'] !== 2) {
                $pending[$g] = true;
                continue;
            }
            foreach ([$m['a'], $m['b']] as $j => $team) {
                $made = $m['score'][$j];
                $against = $m['score'][1 - $j];
                $tables[$g][$team] ??= [0, 0, 0, -$team];
                $tables[$g][$team][0] += $made > $against ? 3 : (int)($made === $against);
                $tables[$g][$team][1] += $made - $against;
                $tables[$g][$team][2] += $made;
            }
        }
        foreach ($tables as $g => $table) {
            if (!isset($pending[$g])) {
                arsort($table, SORT_REGULAR);
                foreach (array_keys($table) as $j => $team) {
                    $results[$g . ($j + 1)] = $team;
                }
            }
        }
        return $results;
    }

    private static function applyScores(array $cup, array $games, mixed $input): array
    {
        if (!self::isList($input, count($games))) {
            throw new InvalidArgumentException('Der Spielplan passt nicht zum Turnierformat.');
        }
        $now = (int)floor(microtime(true) * 1000);
        $busy = $active = [];
        $results = null;
        foreach ($games as $id => $match) {
            $row = $input[$id];
            if (!is_array($row) || !self::isList($row['score'] ?? null, 2)
                || !self::number($row['elapsed'] ?? null) || !self::number($row['start'] ?? null)) {
                throw new InvalidArgumentException('Ungültiger Spielstand oder ungültige Spielzeit.');
            }
            $status = self::integer($row['status'] ?? null, 0, 2, 'Spielstatus');
            $x = self::integer($row['score'][0], 0, 999, 'Spielstand');
            $y = self::integer($row['score'][1], 0, 999, 'Spielstand');
            if ($status === 0) {
                continue;
            }
            if ($match['round'] && $status === 2 && $x === $y) {
                throw new InvalidArgumentException('Ein K.-o.-Spiel braucht einen Sieger.');
            }
            if (($match['round'] || !is_int($match['a']) || !is_int($match['b'])) && $results === null) {
                $results = self::standings($games);
            }
            $a = is_int($match['a']) ? $match['a'] : ($results[$match['a']] ?? null);
            $b = is_int($match['b']) ? $match['b'] : ($results[$match['b']] ?? null);
            if ($a === null || $b === null || $a === $b) {
                throw new InvalidArgumentException('Die Teilnehmer stehen erst nach den vorherigen Spielen fest.');
            }
            if ($status === 1) {
                if (isset($active[$match['field']]) || isset($busy[$a]) || isset($busy[$b])) {
                    throw new InvalidArgumentException('Platz oder Team ist bereits in einem laufenden Spiel belegt.');
                }
                $active[$match['field']] = $busy[$a] = $busy[$b] = true;
            } elseif ($match['round']) {
                $results['W' . $id] = $x > $y ? $a : $b;
                $results['L' . $id] = $x > $y ? $b : $a;
            }
            $games[$id]['status'] = $status;
            $games[$id]['score'] = [$x, $y];
            $games[$id]['start'] = $status === 1 ? (int)max(0, min($now, $row['start'])) : 0;
            $games[$id]['elapsed'] = (int)max(0, min($cup['duration'] * 60, $row['elapsed']));
        }
        return $games;
    }
}
