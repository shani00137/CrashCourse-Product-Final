-- ============================================================================
-- Migration: Add IsPaymentComplete to AppUserTb
--
-- IsPaymentComplete records whether payment / Pro activation has been confirmed
-- for the mobile login account:
--   1 - payment confirmed (Stripe Confirm/Webhook), paid Google Play purchase,
--       or activated by an administrator (also the default for existing users).
--   0 - self-registered Pro/Buy Now user whose payment is still pending. They
--       stay inactive (ApplicantsTb.IsActive = 0) and must complete payment.
--       Explicit 5-day trial users also start at 0 and keep Trial access while
--       their 5-day trial window is active.
-- Program.cs also applies this idempotently at startup.
-- ============================================================================

IF OBJECT_ID('AppUserTb', 'U') IS NULL
BEGIN
    RAISERROR('Table AppUserTb does not exist in this database.', 16, 1);
    RETURN;
END

GO
IF COL_LENGTH('AppUserTb', 'IsPaymentComplete') IS NULL
BEGIN
    ALTER TABLE AppUserTb ADD IsPaymentComplete BIT NOT NULL CONSTRAINT DF_AppUserTb_IsPaymentComplete DEFAULT 1 WITH VALUES;
    PRINT 'Added AppUserTb.IsPaymentComplete';
END
ELSE
BEGIN
    PRINT 'AppUserTb.IsPaymentComplete already exists - skipped';
END

GO
-- Backfill unpaid 0-day self-registered rows created before this migration.
-- Kept in its own batch so SQL Server sees the new column at compile time.
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID('AppUserTb') AND name = 'IsPaymentComplete')
BEGIN
    UPDATE u
    SET u.IsPaymentComplete = 0
    FROM AppUserTb u
    INNER JOIN ApplicantsTb a ON a.ApplicantId = u.ApplicantId
    WHERE u.Source = 'Self'
      AND ISNULL(a.IsActive, 0) = 0
      AND DATEDIFF(SECOND, a.RegistrationDate, a.ExpiryDate) < 300;
END

GO
SELECT name, TYPE_NAME(user_type_id) AS DataType, is_nullable AS IsNullable, default_object_id
FROM sys.columns
WHERE object_id = OBJECT_ID('AppUserTb') AND name = 'IsPaymentComplete';
GO
