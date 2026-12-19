
-- =====================================================
-- CodeNexa - Initial Database Schema
-- PostgreSQL 18
-- =====================================================

BEGIN;

-- -----------------------------------------------------
-- 1. Users
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'customer'
        CHECK (role IN ('customer', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx
ON users (LOWER(email));

-- -----------------------------------------------------
-- 2. Services
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS services (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title_fa VARCHAR(180) NOT NULL,
    title_en VARCHAR(180) NOT NULL,
    slug VARCHAR(180) NOT NULL UNIQUE,
    description_fa TEXT,
    description_en TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------
-- 3. Portfolio Projects
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS portfolio_projects (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title_fa VARCHAR(180) NOT NULL,
    title_en VARCHAR(180) NOT NULL,
    slug VARCHAR(180) NOT NULL UNIQUE,
    description_fa TEXT,
    description_en TEXT,
    category VARCHAR(100),
    cover_image TEXT,
    project_url TEXT,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------
-- 4. Project Requests
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS project_requests (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(30),
    project_title VARCHAR(180) NOT NULL,
    service_id BIGINT REFERENCES services(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    budget_min NUMERIC(14, 2),
    budget_max NUMERIC(14, 2),
    preferred_deadline DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'reviewing',
            'accepted',
            'rejected',
            'completed',
            'cancelled'
        )),
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        budget_min IS NULL
        OR budget_min >= 0
    ),
    CHECK (
        budget_max IS NULL
        OR budget_max >= 0
    ),
    CHECK (
        budget_min IS NULL
        OR budget_max IS NULL
        OR budget_max >= budget_min
    )
);

-- -----------------------------------------------------
-- 5. Consultation Requests
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS consultations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(30),
    subject VARCHAR(180) NOT NULL,
    message TEXT,
    preferred_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'scheduled',
            'completed',
            'cancelled'
        )),
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------
-- 6. Contact Messages
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS contact_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL,
    subject VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------
-- 7. Admin Activity Logs
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    admin_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(120) NOT NULL,
    entity_type VARCHAR(80),
    entity_id BIGINT,
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------
-- 8. Indexes
-- -----------------------------------------------------

CREATE INDEX IF NOT EXISTS project_requests_user_id_idx
ON project_requests(user_id);

CREATE INDEX IF NOT EXISTS project_requests_status_idx
ON project_requests(status);

CREATE INDEX IF NOT EXISTS project_requests_created_at_idx
ON project_requests(created_at DESC);

CREATE INDEX IF NOT EXISTS consultations_status_idx
ON consultations(status);

CREATE INDEX IF NOT EXISTS consultations_created_at_idx
ON consultations(created_at DESC);

CREATE INDEX IF NOT EXISTS contact_messages_created_at_idx
ON contact_messages(created_at DESC);

CREATE INDEX IF NOT EXISTS admin_activity_logs_admin_id_idx
ON admin_activity_logs(admin_id);

CREATE INDEX IF NOT EXISTS portfolio_projects_published_idx
ON portfolio_projects(is_published, display_order);

-- -----------------------------------------------------
-- 9. Automatic updated_at trigger
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_updated_at ON users;
CREATE TRIGGER users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS services_updated_at ON services;
CREATE TRIGGER services_updated_at
BEFORE UPDATE ON services
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS portfolio_projects_updated_at ON portfolio_projects;
CREATE TRIGGER portfolio_projects_updated_at
BEFORE UPDATE ON portfolio_projects
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS project_requests_updated_at ON project_requests;
CREATE TRIGGER project_requests_updated_at
BEFORE UPDATE ON project_requests
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS consultations_updated_at ON consultations;
CREATE TRIGGER consultations_updated_at
BEFORE UPDATE ON consultations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
