import { MySqlAdapter } from "../mysql/MySqlAdapter";
import { DbConnectionInfo, DbEngineType, HealthCheckResult } from "../../DatabaseAdapter";

export class MariaDbAdapter extends MySqlAdapter {
  constructor(info: DbConnectionInfo) {
    super(info);
  }

  override getEngineType(): DbEngineType {
    return "mariadb";
  }

  override async healthCheck(): Promise<HealthCheckResult> {
    try {
      if (!this.pool) {
        return {
          connected: false,
          engine: "mariadb",
          version: "N/A",
          migrationStatus: "Disconnected",
          error: "Not connected to MariaDB pool"
        };
      }
      const rows = await this.query<{ version: string }>("SELECT VERSION() as version");
      const ver = rows[0]?.version || "MariaDB 10.x/11.x";
      return {
        connected: true,
        engine: "mariadb",
        version: ver.includes("MariaDB") ? ver : `MariaDB (${ver})`,
        migrationStatus: "Up to date",
        databaseName: this.connectionInfo.database || "devworkspace"
      };
    } catch (err: any) {
      return {
        connected: false,
        engine: "mariadb",
        version: "N/A",
        migrationStatus: "Error",
        error: err.message
      };
    }
  }
}
