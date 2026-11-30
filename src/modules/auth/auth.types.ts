export interface SessionPayload {
  userId: string;
  email: string;
  username: string;
}

export interface AuthUserResponse {
  id: string;
  email: string;
  profile: {
    fullName: string;
    username: string;
    profileImage: string | null;
    bio: string | null;
    timeZone: string;
  };
}
