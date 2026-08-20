import { WorkerProfile } from "../../../src/types";

export interface IWorkerRepository {
  getWorkers(): Promise<WorkerProfile[]>;
  saveWorker(worker: WorkerProfile): Promise<WorkerProfile>;
  approveWorker(workerId: string, isApproved: boolean): Promise<boolean>;
}
