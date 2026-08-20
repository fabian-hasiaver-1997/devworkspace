import { Task } from "../../../src/types";

export interface ITaskRepository {
  getAllTasks(): Promise<Task[]>;
  getTaskById(id: string): Promise<Task | null>;
  saveTasks(tasks: Task[]): Promise<void>;
  updateTask(task: Task): Promise<void>;
  assignTask(taskId: string, workerId: string): Promise<Task | null>;
}
