SET NAMES utf8mb4;

-- Prices move from PLN (DECIMAL) to Swapcoins (whole numbers): 1 PLN = 13 SC.
UPDATE listings SET price_amount = ROUND(price_amount * 13) WHERE price_amount IS NOT NULL;
ALTER TABLE listings MODIFY price_amount INT UNSIGNED NULL;
