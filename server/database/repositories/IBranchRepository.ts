import { BranchLog } from "../../../src/types";

export interface IBranchRepository {
  getLogs(): Promise<BranchLog[]>;
  logBranch(branchName: string, userId: string, taskId?: string, repoName?: string): Promise<void>;
}
