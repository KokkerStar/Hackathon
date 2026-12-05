SET NAMES utf8mb4;

ALTER TABLE users
    ADD COLUMN sc_balance INT UNSIGNED NOT NULL DEFAULT 0,
    ADD COLUMN referral_code VARCHAR(12) NULL,
    ADD COLUMN referred_by INT UNSIGNED NULL,
    ADD COLUMN referral_rewarded_at DATETIME NULL,
    ADD COLUMN bio VARCHAR(300) NULL,
    ADD UNIQUE KEY uq_users_referral_code (referral_code),
    ADD CONSTRAINT fk_users_referred_by FOREIGN KEY (referred_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE takeovers ADD COLUMN completed_at DATETIME NULL;

CREATE TABLE sc_transactions (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    amount INT NOT NULL,
    balance_after INT UNSIGNED NOT NULL,
    kind ENUM('signup_bonus','listing_reward','referral_bonus','quest_reward','order_payment','order_earning','completion_bonus') NOT NULL,
    description VARCHAR(200) NOT NULL,
    listing_id INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sc_tx_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_sc_tx_listing FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE SET NULL,
    CONSTRAINT chk_sc_tx_amount CHECK (amount <> 0),
    INDEX idx_sc_tx_user (user_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_polish_ci;

CREATE TABLE quest_claims (
    user_id INT UNSIGNED NOT NULL,
    quest_key VARCHAR(40) NOT NULL,
    period_key VARCHAR(10) NOT NULL,
    reward INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, quest_key, period_key),
    CONSTRAINT fk_quest_claims_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_polish_ci;
