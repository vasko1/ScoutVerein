<?php
declare(strict_types=1);
require_once __DIR__ . '/../app/rules.php';

// One input and one result per line, used by the cross-language regression suite.
while (($line = fgets(STDIN)) !== false) {
    $cup = json_decode($line, true, 512, JSON_THROW_ON_ERROR);
    try {
        $result = normalizeTournament($cup);
    } catch (InvalidArgumentException $error) {
        $result = null;
    }
    echo json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), "\n";
}
