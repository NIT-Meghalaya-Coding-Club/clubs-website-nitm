export type UserRole = "USER" | "ADMIN";

export type AuthenticatedUser = {
  id: number;
  role: UserRole;
};

export type AuthUser = AuthenticatedUser & {
  name: string;
  email: string;
};
