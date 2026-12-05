SET NAMES utf8mb4;

-- Swap it has only two price kinds: fixed (amount in SC) and free. The ENUM keeps the old values
-- (historical rows), but the application no longer accepts them.
-- (a) "Do negocjacji" with an amount becomes a fixed price with that amount.
UPDATE listings SET price_type = 'fixed' WHERE price_type = 'negotiable' AND price_amount IS NOT NULL;

-- (b) Everything else (negotiable without an amount, exchange) has no price we could honestly invent: close it.
UPDATE listings SET status = 'closed' WHERE price_type IN ('negotiable', 'exchange') AND status <> 'closed';
