import { api } from "./client";

export type Announcement = {
  id: number;
  clinicId: number;
  clinicName: string;
  authorName: string;
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  createdAt: string;
  activeUntil: string | null;
};

export async function listAnnouncements() {
  const { data } = await api.get("/api/announcements");
  return data.data as Announcement[];
}

export async function createAnnouncement(input: {
  clinicId: number;
  message: string;
  severity?: "INFO" | "WARNING" | "CRITICAL";
  activeMinutes?: number;
}) {
  const { data } = await api.post("/api/announcements", input);
  return data.announcement as Announcement;
}

export async function deleteAnnouncement(id: number) {
  await api.delete(`/api/announcements/${id}`);
}

export async function listClinics() {
  const { data } = await api.get("/api/clinics?page=1&limit=20");
  return data.data as { id: number; name: string }[];
}
