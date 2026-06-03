CREATE TABLE audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    action VARCHAR(60),
    resource_type VARCHAR(40),
    resource_id UUID,
    ip VARCHAR(45),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);
