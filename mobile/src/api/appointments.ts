import { api } from "./client";

export type Appointment = {
  id: number;
  patientId: number;
  doctorId: number;
  clinicId: number;
  appointmentDate: string;
  tokenNumber: number;
  status: string;
};

export type Clinic = {
  id: number;
  name: string;
  address: string;
};

export type Doctor = {
  id: number;
  name: string;
  specialization: string | null;
  clinicId: number;
};

export async function listClinics() {
  const { data } = await api.get("/api/clinics?page=1&limit=20");
  return data.data as Clinic[];
}

export async function listDoctors(clinicId: number) {
  const { data } = await api.get(`/api/clinics/${clinicId}/doctors`);
  return data.data as Doctor[];
}

export async function bookAppointment(input: {
  doctorId: number;
  clinicId: number;
  appointmentDate: string;
}) {
  const { data } = await api.post("/api/appointments", input);
  return data.appointment as Appointment;
}
