import { AppConfig } from "../../../src/types";

export interface IConfigRepository {
  getConfig(): Promise<AppConfig | null>;
  saveConfig(config: AppConfig): Promise<AppConfig>;
}
