export interface AppointmentTypeDto {
  id: string;
  hostId: string;
  title: string;
  slug: string;
  description: string | null;
  durationMinutes: number;
  location: string;
  color: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
