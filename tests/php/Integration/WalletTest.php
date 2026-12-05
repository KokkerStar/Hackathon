<?php

declare(strict_types=1);

namespace Tests\Integration;

use App\Http\ApiException;
use App\Wallet\WalletService;
use LogicException;

final class WalletTest extends HttpServerTestCase
{
    private const EMAIL = 'wallet@example.com';

    protected function setUp(): void
    {
        parent::setUp();
        self::$pdo->exec("DELETE FROM users WHERE email = '" . self::EMAIL . "'");
    }

    /** @return array{int,array} user id and register body */
    private function register(): array
    {
        [, $body] = $this->call('POST', '/api/auth/register', ['email' => self::EMAIL, 'password' => 'tajnehaslo1', 'display_name' => 'Wallet Test']);

        return [$body['user']['id'], $body];
    }

    private function rows(int $userId): array
    {
        $st = self::$pdo->prepare('SELECT * FROM sc_transactions WHERE user_id = ? ORDER BY id');
        $st->execute([$userId]);

        return $st->fetchAll();
    }

    public function testRegisterGrantsWelcomeBonus(): void
    {
        [$id, $body] = $this->register();
        $this->assertSame(100, $body['user']['sc_balance']);
        $rows = $this->rows($id);
        $this->assertCount(1, $rows);
        $this->assertSame('signup_bonus', $rows[0]['kind']);
        $this->assertSame('Bonus powitalny za założenie konta', $rows[0]['description']);
        $this->assertSame(100, (int) $rows[0]['amount']);
        $this->assertSame(100, (int) $rows[0]['balance_after']);
    }

    public function testMeReturnsBalance(): void
    {
        $this->register();
        [$s, $me] = $this->call('GET', '/api/auth/me');
        $this->assertSame(200, $s);
        $this->assertSame(100, $me['user']['sc_balance']);
    }

    public function testDebitMoreThanBalanceThrows402AndChangesNothing(): void
    {
        [$id] = $this->register();
        $wallet = new WalletService(self::$pdo);
        self::$pdo->beginTransaction();
        try {
            $wallet->debit($id, 101, 'order_payment', 'Za dużo');
            $this->fail('expected ApiException');
        } catch (ApiException $e) {
            $this->assertSame(402, $e->status());
            $this->assertSame('insufficient_funds', $e->errorCode());
            $this->assertSame('Masz za mało Swapcoinów.', $e->getMessage());
        } finally {
            self::$pdo->rollBack();
        }
        $this->assertSame(100, $wallet->balance($id));
        $this->assertCount(1, $this->rows($id));
    }

    public function testCreditAndDebitRequireOpenTransaction(): void
    {
        [$id] = $this->register();
        $this->expectException(LogicException::class);
        (new WalletService(self::$pdo))->credit($id, 5, 'quest_reward', 'x');
    }

    public function testLedgerSumEqualsBalance(): void
    {
        [$id] = $this->register();
        $wallet = new WalletService(self::$pdo);
        self::$pdo->beginTransaction();
        $c = $wallet->credit($id, 5, 'quest_reward', 'Nagroda');
        $d = $wallet->debit($id, 3, 'order_payment', 'Zakup');
        self::$pdo->commit();
        $this->assertSame(105, $c['balance_after']);
        $this->assertSame(-3, $d['amount']);
        $this->assertSame(102, $d['balance_after']);
        $this->assertSame(102, $wallet->balance($id));
        $sum = (int) self::$pdo->query("SELECT SUM(amount) FROM sc_transactions WHERE user_id = $id")->fetchColumn();
        $this->assertSame(102, $sum);
    }

    public function testHistoryNewestFirstAndLimited(): void
    {
        [$id] = $this->register();
        $wallet = new WalletService(self::$pdo);
        self::$pdo->beginTransaction();
        foreach ([1, 2, 3] as $n) {
            $wallet->credit($id, $n, 'quest_reward', "Nagroda $n");
        }
        self::$pdo->commit();
        $h = $wallet->history($id, 2);
        $this->assertCount(2, $h);
        $this->assertSame('Nagroda 3', $h[0]['description']);
        $this->assertSame('Nagroda 2', $h[1]['description']);
        $this->assertSame(['id', 'amount', 'balance_after', 'kind', 'description', 'listing_id', 'created_at'], array_keys($h[0]));
        $this->assertCount(4, $wallet->history($id));
    }

    public function testNonPositiveAmountsAreRejected(): void
    {
        [$id] = $this->register();
        $wallet = new WalletService(self::$pdo);
        foreach (['debit', 'credit'] as $method) {
            foreach ([-5, 0] as $amount) {
                self::$pdo->beginTransaction();
                try {
                    $wallet->$method($id, $amount, 'quest_reward', 'x');
                    $this->fail("$method($amount) should throw");
                } catch (LogicException) {
                    $this->addToAssertionCount(1);
                } finally {
                    self::$pdo->rollBack();
                }
            }
        }
        $this->assertSame(100, $wallet->balance($id));
    }
}
