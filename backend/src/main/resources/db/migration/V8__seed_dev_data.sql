-- Dev seed: one demo doctor + two demo patients
-- OTP for all: check backend logs (MockOtpService)

INSERT INTO users (id, phone, role, full_name, language) VALUES
  ('00000000-0000-0000-0000-000000000001', '919876543210', 'DOCTOR', 'Dr. Demo Doctor', 'hi'),
  ('00000000-0000-0000-0000-000000000002', '919876543211', 'PATIENT', 'Ramesh Kumar', 'hi'),
  ('00000000-0000-0000-0000-000000000003', '919876543212', 'PATIENT', 'Sunita Devi', 'hi');

INSERT INTO doctors (id, user_id, clinic_name, speciality, qualifications, consultation_fee) VALUES
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Demo Clinic', 'General Physician', 'MBBS, MD', 300.00);

INSERT INTO patients (id, user_id, gender, created_by_doctor_id) VALUES
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'MALE',   '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'FEMALE', '10000000-0000-0000-0000-000000000001');
