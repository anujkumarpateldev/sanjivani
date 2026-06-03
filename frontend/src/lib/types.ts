// Mirror of backend DTOs

export type Role = 'DOCTOR' | 'PATIENT';

export interface User {
  id: string;
  phone: string;
  role: Role;
  fullName: string;
  language: string;
}

export interface Doctor {
  id: string;
  userId: string;
  clinicName: string;
  speciality: string;
  registrationNo: string;
  qualifications: string;
  consultationFee: number;
}

export interface Patient {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  allergies: string[];
  chronicConditions: string[];
}

export interface Appointment {
  id: string;
  doctorId: string;
  patientId: string;
  slotStart: string;
  slotEnd: string;
  status: 'BOOKED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  reason?: string;
}

export interface Vitals {
  temp?: string;
  bp?: string;
  pulse?: string;
  spo2?: string;
  weight?: string;
}

export interface DiagnosisItem {
  icd10: string;
  label: string;
}

export interface Consultation {
  id: string;
  appointmentId?: string;
  doctorId: string;
  patientId: string;
  chiefComplaint?: string;
  vitals: Vitals;
  diagnosis: DiagnosisItem[];
  examinationNotes?: string;
  followUpDate?: string;
}

export interface Medicine {
  name: string;
  strength: string;
  dosage: string;
  frequency: string;
  duration: string;
  timing: string;
  notes?: string;
}

export interface Prescription {
  id: string;
  consultationId: string;
  medicines: Medicine[];
  advice?: string;
  pdfUrl?: string;
  sentToPatientAt?: string;
}

export interface Bill {
  id: string;
  consultationId: string;
  amount: number;
  status: 'PENDING' | 'PAID';
  paymentMethod?: string;
  paymentRef?: string;
  paidAt?: string;
}

export interface Drug {
  name: string;
  strength: string;
}
