-- ============================================================================
-- Migration: Add Source to AppUserTb
-- Database: db_aa41a7_rahatzaman (SQL5052.site4now.net)
--
-- Source records how the mobile user was created by the server:
--   'Staff' - created from the admin/staff panel (authenticated admin token)
--   'Self'  - self-registered through the mobile app or the store portal
-- Existing rows default to 'Self'.
-- Idempotent: safe to run more than once.
-- ============================================================================

IF OBJECT_ID('AppUserTb', 'U') IS NULL
BEGIN
    RAISERROR('Table AppUserTb does not exist in this database.', 16, 1);
    RETURN;
END

GO
IF COL_LENGTH('AppUserTb', 'Source') IS NULL
BEGIN
    ALTER TABLE AppUserTb ADD Source NVARCHAR(20) NOT NULL CONSTRAINT DF_AppUserTb_Source DEFAULT 'Self';
    PRINT 'Added AppUserTb.Source';
END
ELSE
BEGIN
    PRINT 'AppUserTb.Source already exists - skipped';
END

GO
UPDATE AppUserTb
SET Source = 'Self'
WHERE Source IS NULL OR LTRIM(RTRIM(Source)) = '';

GO
SELECT c.name AS ColumnName, t.name AS DataType, c.max_length AS MaxLength, c.is_nullable AS IsNullable
FROM sys.columns c
JOIN sys.types t ON c.user_type_id = t.user_type_id
WHERE c.object_id = OBJECT_ID('AppUserTb')
  AND c.name = 'Source';

GO
PRINT 'Migration complete: AppUserTb now has Source.';
GO
