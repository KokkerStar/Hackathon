SET NAMES utf8mb4;

-- Backfill for databases that already had data before Swapcoins (003). On a fresh database
-- (migrations run before the seed) there are no users or takeovers yet, so this is a no-op.

-- (a) Every user without a welcome bonus gets 100 SC, with a matching ledger row.
--     Balance first, then the ledger row reads the new balance as balance_after.
UPDATE users u SET u.sc_balance = u.sc_balance + 100
WHERE NOT EXISTS (SELECT 1 FROM sc_transactions t WHERE t.user_id = u.id AND t.kind = 'signup_bonus');

INSERT INTO sc_transactions (user_id, amount, balance_after, kind, description)
SELECT u.id, 100, u.sc_balance, 'signup_bonus', 'Bonus powitalny za założenie konta'
FROM users u
WHERE NOT EXISTS (SELECT 1 FROM sc_transactions t WHERE t.user_id = u.id AND t.kind = 'signup_bonus')
ORDER BY u.id;

-- (b) Takeovers from before this migration count as finished when they were taken.
--     No money moves: they were agreed before prices were in SC.
UPDATE takeovers SET completed_at = created_at WHERE completed_at IS NULL;
