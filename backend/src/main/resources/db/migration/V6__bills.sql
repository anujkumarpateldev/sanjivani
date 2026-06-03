CREATE TABLE bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultation_id UUID NOT NULL REFERENCES consultations(id),
    amount NUMERIC(10,2) NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'PENDING',
    payment_method VARCHAR(12),
    payment_ref VARCHAR(120),
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
