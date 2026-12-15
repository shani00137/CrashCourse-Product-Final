-- Add duration-based prices to CourseTb (30/45/60/90 days)
IF COL_LENGTH('CourseTb', 'Price30Days') IS NULL
BEGIN
    ALTER TABLE CourseTb ADD Price30Days float NOT NULL CONSTRAINT DF_CourseTb_Price30Days DEFAULT 0;
END
GO
IF COL_LENGTH('CourseTb', 'Price45Days') IS NULL
BEGIN
    ALTER TABLE CourseTb ADD Price45Days float NOT NULL CONSTRAINT DF_CourseTb_Price45Days DEFAULT 0;
END
GO
IF COL_LENGTH('CourseTb', 'Price60Days') IS NULL
BEGIN
    ALTER TABLE CourseTb ADD Price60Days float NOT NULL CONSTRAINT DF_CourseTb_Price60Days DEFAULT 0;
END
GO
IF COL_LENGTH('CourseTb', 'Price90Days') IS NULL
BEGIN
    ALTER TABLE CourseTb ADD Price90Days float NOT NULL CONSTRAINT DF_CourseTb_Price90Days DEFAULT 0;
END
GO
