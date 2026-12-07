CREATE TABLE dbo.LeadOutbox (
    SubmissionId varchar(36) NOT NULL,
    Payload nvarchar(max) NOT NULL,
    PayloadHash binary(32) NOT NULL,
    Status varchar(16) NOT NULL,
    Attempts int NOT NULL CONSTRAINT DF_LeadOutbox_Attempts DEFAULT 0,
    CreatedAtUtc datetime2(3) NOT NULL CONSTRAINT DF_LeadOutbox_Created DEFAULT SYSUTCDATETIME(),
    UpdatedAtUtc datetime2(3) NOT NULL CONSTRAINT DF_LeadOutbox_Updated DEFAULT SYSUTCDATETIME(),
    NextAttemptAtUtc datetime2(3) NOT NULL CONSTRAINT DF_LeadOutbox_Next DEFAULT SYSUTCDATETIME(),
    LeaseId uniqueidentifier NULL,
    LeaseUntilUtc datetime2(3) NULL,
    LastHttpStatus int NULL,
    CONSTRAINT PK_LeadOutbox PRIMARY KEY (SubmissionId),
    CONSTRAINT CK_LeadOutbox_Status CHECK (Status IN ('pending', 'leased', 'delivered', 'review')),
    CONSTRAINT CK_LeadOutbox_Payload CHECK (ISJSON(Payload) = 1)
);

CREATE INDEX IX_LeadOutbox_Queue ON dbo.LeadOutbox (Status, NextAttemptAtUtc, LeaseUntilUtc);
CREATE INDEX IX_LeadOutbox_Retention ON dbo.LeadOutbox (Status, UpdatedAtUtc);
