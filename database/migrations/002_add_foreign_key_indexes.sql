
-- =====================================================
-- CodeNexa - Foreign Key Indexes
-- Migration: 002
-- PostgreSQL 18
-- =====================================================

BEGIN;

-- Index for project_requests.service_id
CREATE INDEX IF NOT EXISTS project_requests_service_id_idx
ON project_requests(service_id);

-- Index for consultations.user_id
CREATE INDEX IF NOT EXISTS consultations_user_id_idx
ON consultations(user_id);

COMMIT;
