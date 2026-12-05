<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\SessionGuard;
use App\Http\JsonResponse;
use App\Http\Request;
use App\Rewards\ReferralService;
use App\Support\Db;
use App\Wallet\WalletService;

final class WalletController
{
    public function show(Request $request, array $params = []): JsonResponse
    {
        $userId = SessionGuard::requireUser();
        $pdo = Db::connection();
        $wallet = new WalletService($pdo);
        $code = (new ReferralService($pdo, $wallet))->codeFor($userId);

        $invited = $pdo->prepare('SELECT COUNT(*) FROM users WHERE referred_by = ?');
        $invited->execute([$userId]);
        $rewarded = $pdo->prepare("SELECT COUNT(*), COALESCE(SUM(amount), 0) FROM sc_transactions WHERE user_id = ? AND kind = 'referral_bonus'");
        $rewarded->execute([$userId]);
        [$rewardedCount, $earned] = $rewarded->fetch(\PDO::FETCH_NUM);

        return JsonResponse::ok([
            'balance' => $wallet->balance($userId),
            'referral' => [
                'code' => $code,
                'link_path' => '/register.html?ref=' . $code,
                'invited' => (int) $invited->fetchColumn(),
                'rewarded' => (int) $rewardedCount,
                'earned' => (int) $earned,
            ],
            'transactions' => $wallet->history($userId, 30),
        ]);
    }
}
