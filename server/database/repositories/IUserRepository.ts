export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  passwordHash?: string;
  role: "project_leader" | "developer";
  isApproved?: boolean;
  avatarUrl?: string;
  specialty?: string;
  status?: string;
  favoriteIde?: string;
}

export interface IUserRepository {
  register(user: Omit<UserRecord, "id">): Promise<UserRecord>;
  login(email: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  emailExists(email: string): Promise<boolean>;
  updatePassword(email: string, passwordHash: string): Promise<void>;
  updateLastLogin(email: string): Promise<void>;
  getAllUsers(): Promise<UserRecord[]>;
  updateApprovalStatus(userId: string, isApproved: boolean): Promise<void>;
  findLeaders(): Promise<UserRecord[]>;
  findAll(): Promise<UserRecord[]>;
}
