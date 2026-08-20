import { UserRepository } from "./UserRepository";
import { TaskRepository } from "./TaskRepository";
import { WorkerRepository } from "./WorkerRepository";
import { ConfigRepository } from "./ConfigRepository";
import { AuditRepository } from "./AuditRepository";
import { MessageRepository } from "./MessageRepository";
import { BranchRepository } from "./BranchRepository";

export * from "./IUserRepository";
export * from "./ITaskRepository";
export * from "./IWorkerRepository";
export * from "./IConfigRepository";
export * from "./IAuditRepository";
export * from "./IMessageRepository";
export * from "./IBranchRepository";

export const userRepository = new UserRepository();
export const taskRepository = new TaskRepository();
export const workerRepository = new WorkerRepository();
export const configRepository = new ConfigRepository();
export const auditRepository = new AuditRepository();
export const messageRepository = new MessageRepository();
export const branchRepository = new BranchRepository();
