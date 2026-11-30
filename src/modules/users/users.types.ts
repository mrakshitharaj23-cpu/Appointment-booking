export interface HostPublicProfile {
  userId: string;
  fullName: string;
  username: string;
  profileImage: string | null;
  bio: string | null;
  timeZone: string;
  defaultSlotMinutes: number;
  bufferMinutes: number;
  minAdvanceMinutes: number;
  maxAdvanceDays: number;
}

export interface HostPrivateProfile extends HostPublicProfile {
  email: string;
}
