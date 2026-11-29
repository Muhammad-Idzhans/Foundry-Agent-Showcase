-- ============================================================================
-- AZURE SQL SEED SCRIPT FOR FOUNDRY AGENT SHOWCASE (ELIGIBILITY CHECKER)
-- Run this in Azure Portal -> SQL Database -> Query Editor
-- ============================================================================

CREATE TABLE GrantProgrammes (
    ProgrammeCode NVARCHAR(20) PRIMARY KEY,
    ProgrammeName NVARCHAR(150) NOT NULL,
    ManagingAgency NVARCHAR(120) NOT NULL,
    PortalUrl NVARCHAR(200) NOT NULL,
    MaxGrantAmountMYR DECIMAL(15, 2) NOT NULL,
    MaxDurationMonths INT NOT NULL,
    MinCompanyAgeYears DECIMAL(4, 1) NOT NULL,
    MaxCompanyAgeYears DECIMAL(4, 1) NULL,
    MinLocalEquityPct INT NOT NULL,
    MaxAnnualRevenueMYR DECIMAL(15, 2) NOT NULL,
    MinEmployees INT NOT NULL,
    MinTrlLevel INT NOT NULL,
    TargetSectors NVARCHAR(300) NOT NULL,
    RequiresUniversityPartner BIT NOT NULL DEFAULT 0
);

INSERT INTO GrantProgrammes VALUES
('TCF-2026', 'Technology Commercialisation Fund (TCF)', 'MTDC & Commercialisation Division', 'https://edana.mosti.gov.my', 3500000.00, 24, 2.0, NULL, 51, 50000000.00, 10, 6, 'Deep-Tech, AI, Manufacturing, Biotech, Advanced Engineering', 0),
('AIF-2026', 'Applied Innovation Fund (AIF)', 'Innovation & Applied R&D Division', 'https://edana.mosti.gov.my', 1500000.00, 18, 1.0, NULL, 51, 25000000.00, 5, 4, 'AI, Robotics, Software, Biotech, Green Tech, IoT', 0),
('START-2026', 'Early-Stage Startup Catalyst Grant (CIP Spark)', 'Cradle Fund (MYStartup)', 'https://www.cradle.com.my', 500000.00, 12, 0.5, 3.0, 51, 5000000.00, 2, 3, 'Tech Startups, Digital Platforms, AI, SaaS, Hardware Spin-offs', 0),
('GREEN-2026', 'Green & Sustainable Tech Innovation Grant', 'Green Technology Division', 'https://edana.mosti.gov.my', 2500000.00, 24, 1.5, NULL, 51, 50000000.00, 5, 5, 'Renewable Energy, EV, Carbon Capture, Circular Economy, ESG', 0),
('DEEP-2026', 'National Deep-Tech Consortium Grant', 'MIMOS & Strategic R&D Division', 'https://edana.mosti.gov.my', 5000000.00, 36, 3.0, NULL, 60, 100000000.00, 15, 5, 'Semiconductors, Quantum, National AI, Advanced Materials', 1);
