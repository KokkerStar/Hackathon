<?php

declare(strict_types=1);

namespace App\Quests;

use App\Http\ApiException;
use App\Support\Db;
use App\Wallet\WalletService;
use PDO;
use PDOException;

final class QuestService
{
    public const DEFINITIONS = [
        'weekly_purchase' => [
            'title' => 'Skorzystaj z 1 oferty',
            'description' => 'Zamów pomoc lub skorzystaj z oferty. Liczy się, gdy potwierdzisz realizację.',
            'target' => 1, 'reward' => 20, 'period' => 'weekly',
        ],
        'weekly_completion' => [
            'title' => 'Zrealizuj 1 zlecenie',
            'description' => 'Wykonaj zlecenie. Liczy się, gdy zleceniodawca potwierdzi realizację.',
            'target' => 1, 'reward' => 30, 'period' => 'weekly',
        ],
        'weekly_votes' => [
            'title' => 'Oceń 3 ogłoszenia',
            'description' => 'Oceń łapką ogłoszenia innych osób.',
            'target' => 3, 'reward' => 10, 'period' => 'weekly',
        ],
        'profile_complete' => [
            'title' => 'Uzupełnij profil',
            'description' => 'Wybierz miasto i napisz kilka zdań o sobie (min. 20 znaków).',
            'target' => 1, 'reward' => 15, 'period' => 'once',
        ],
    ];

    public function __construct(private readonly PDO $pdo, private readonly WalletService $wallet)
    {
    }

    public static function make(): self
    {
        $pdo = Db::connection();

        return new self($pdo, new WalletService($pdo));
    }

    public function list(int $userId): array
    {
        $week = $this->week();
        $claims = $this->pdo->prepare('SELECT quest_key, period_key FROM quest_claims WHERE user_id = ?');
        $claims->execute([$userId]);
        $claimed = [];
        foreach ($claims->fetchAll() as $c) {
            $claimed[$c['quest_key'] . '|' . $c['period_key']] = true;
        }

        $items = [];
        foreach (self::DEFINITIONS as $key => $d) {
            $periodKey = $d['period'] === 'once' ? 'once' : $week['key'];
            $progress = min($d['target'], $this->progress($userId, $key));
            $isClaimed = isset($claimed["$key|$periodKey"]);
            $items[] = [
                'key' => $key,
                'title' => $d['title'],
                'description' => $d['description'],
                'target' => $d['target'],
                'progress' => $progress,
                'reward' => $d['reward'],
                'period' => $d['period'],
                'claimed' => $isClaimed,
                'claimable' => $progress >= $d['target'] && !$isClaimed,
            ];
        }

        return ['period' => $week, 'items' => $items];
    }

    /** @return array{balance:int,transaction:array} */
    public function claim(int $userId, string $key): array
    {
        $d = self::DEFINITIONS[$key] ?? null;
        if ($d === null) {
            throw new ApiException(404, 'unknown_quest', 'Nie ma takiego zadania.');
        }
        $periodKey = $d['period'] === 'once' ? 'once' : $this->week()['key'];

        $this->pdo->beginTransaction();
        try {
            // Serialize concurrent claims of the same user before checking progress.
            $this->pdo->prepare('SELECT id FROM users WHERE id = ? FOR UPDATE')->execute([$userId]);
            if ($this->progress($userId, $key) < $d['target']) {
                throw new ApiException(409, 'quest_incomplete', 'Zadanie nie jest jeszcze ukończone.');
            }
            try {
                $this->pdo->prepare('INSERT INTO quest_claims (user_id, quest_key, period_key, reward) VALUES (?, ?, ?, ?)')
                    ->execute([$userId, $key, $periodKey, $d['reward']]);
            } catch (PDOException $e) {
                if (($e->errorInfo[1] ?? 0) === 1062) {
                    throw new ApiException(409, 'quest_claimed', 'Nagroda została już odebrana.');
                }
                throw $e;
            }
            $tx = $this->wallet->credit($userId, $d['reward'], 'quest_reward', 'Zadanie: ' . $d['title']);
            $this->pdo->commit();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return ['balance' => $tx['balance_after'], 'transaction' => $tx];
    }

    /** @return array{key:string,starts_on:string,ends_on:string} ISO week of MySQL's today. */
    private function week(): array
    {
        $r = $this->pdo->query(
            "SELECT DATE_FORMAT(CURDATE(), '%x-W%v') AS k,
                    DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY) AS s,
                    DATE_ADD(CURDATE(), INTERVAL 6 - WEEKDAY(CURDATE()) DAY) AS e"
        )->fetch();

        return ['key' => $r['k'], 'starts_on' => $r['s'], 'ends_on' => $r['e']];
    }

    private function progress(int $userId, string $key): int
    {
        $sql = match ($key) {
            'weekly_votes' => 'SELECT COUNT(*) FROM votes WHERE user_id = ? AND YEARWEEK(created_at, 3) = YEARWEEK(NOW(), 3)',
            'weekly_purchase' => "SELECT COUNT(*) FROM takeovers t JOIN listings l ON l.id = t.listing_id
                WHERE t.completed_at IS NOT NULL AND YEARWEEK(t.completed_at, 3) = YEARWEEK(NOW(), 3)
                AND ((l.type = 'offer' AND t.user_id = ?) OR (l.type = 'need' AND l.user_id = ?))",
            'weekly_completion' => "SELECT COUNT(*) FROM takeovers t JOIN listings l ON l.id = t.listing_id
                WHERE t.completed_at IS NOT NULL AND YEARWEEK(t.completed_at, 3) = YEARWEEK(NOW(), 3)
                AND ((l.type = 'offer' AND l.user_id = ?) OR (l.type = 'need' AND t.user_id = ?))",
            'profile_complete' => 'SELECT COUNT(*) FROM users WHERE id = ? AND city_id IS NOT NULL AND CHAR_LENGTH(TRIM(COALESCE(bio, \'\'))) >= 20',
        };
        $st = $this->pdo->prepare($sql);
        $st->execute(in_array($key, ['weekly_purchase', 'weekly_completion'], true) ? [$userId, $userId] : [$userId]);

        return (int) $st->fetchColumn();
    }
}
