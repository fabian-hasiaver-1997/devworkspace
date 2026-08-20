import { User } from "./types";

export interface IdentityStore {
  createUser(user: Omit<User, "id"> & { id?: string }): Promise<User>;
  findUserByEmail(email: string): Promise<User | null>;
  findUserById(id: string): Promise<User | null>;
  updateUser(id: string, data: Partial<User>): Promise<User>;
  deleteUser(id: string): Promise<void>;
  countProjectLeaders(): Promise<number>;
  getAllUsers(): Promise<User[]>;
  updatePassword(email: string, passwordHash: string): Promise<void>;
  updateLastLogin(email: string): Promise<void>;
  updateApprovalStatus(userId: string, isApproved: boolean): Promise<void>;
  isReady(): boolean;
}
