-- ============================================================================
-- Migration: Add Discount to CourseTb
-- Database: db_aa41a7_rahatzaman (SQL5052.site4now.net)
--
-- Discount is a percentage (0-100) applied on top of SaleRate by the store,
-- checkout and Stripe pricing. 0 means no discount.
-- Idempotent: safe to run more than once.
-- ============================================================================

IF OBJECT_ID('CourseTb', 'U') IS NULL
BEGIN
    RAISERROR('Table CourseTb does not exist in this database.', 16, 1);
    RETURN;
END

GO
IF COL_LENGTH('CourseTb', 'Discount') IS NULL
BEGIN
    ALTER TABLE CourseTb ADD Discount FLOAT NOT NULL CONSTRAINT DF_CourseTb_Discount DEFAULT 0;
    PRINT 'Added CourseTb.Discount';
END
ELSE
BEGIN
    PRINT 'CourseTb.Discount already exists - skipped';
END

GO
UPDATE CourseTb
SET Discount = 0
WHERE Discount IS NULL OR Discount < 0;

GO
SELECT c.name AS ColumnName, t.name AS DataType, c.is_nullable AS IsNullable
FROM sys.columns c
JOIN sys.types t ON c.user_type_id = t.user_type_id
WHERE c.object_id = OBJECT_ID('CourseTb')
  AND c.name = 'Discount';

GO
PRINT 'Migration complete: CourseTb now has Discount.';
GO
