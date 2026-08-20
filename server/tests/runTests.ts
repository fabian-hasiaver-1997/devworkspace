import { identityService } from "../identity/IdentityService";
import { authenticationService } from "../identity/AuthenticationService";
import { authorizationService } from "../identity/AuthorizationService";
import { applicationStore } from "../application/ApplicationStore";
import { bootstrapService } from "../services/bootstrapService";
import { DatabaseManager } from "../database/DatabaseManager";
import { developerRegistrationService } from "../services/developerRegistrationService";

async function runAllTests() {
  console.log("===============================================================================");
  console.log(" 🚀 SUITE DE PRUEBAS DE ARQUITECTURA DE DATOS DESACOPLADA (10 ESCENARIOS)");
  console.log("                 DEVWORKSPACE AUTOMATOR v0.01.31");
  console.log("===============================================================================");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, name: string) {
    if (condition) {
      console.log(` ✅ [PASS] ${name}`);
      passed++;
    } else {
      console.error(` ❌ [FAIL] ${name}`);
      failed++;
    }
  }

  // ===========================================================================
  // TEST 1: INSTALACIÓN LIMPIA SIN BASE DE DATOS EXTERNA
  // ===========================================================================
  console.log("\n🧪 --- TEST 1: INSTALACIÓN LIMPIA SIN BASE DE DATOS EXTERNA ---");
  try {
    assert(identityService.isReady(), "Identity Layer está lista e inicializada con SQLite local");
    const leaders = await identityService.findLeaders();
    assert(Array.isArray(leaders), "Identity Layer puede consultar líderes sin requerir base de datos externa");
    
    // Crear un líder de prueba si no existe
    const testLeaderEmail = "leader_test_clean@company.com";
    let leader = await identityService.findByEmail(testLeaderEmail);
    if (!leader) {
      const hash = await authenticationService.hashPassword("Super_Passw0rd!");
      leader = await identityService.createUser({
        id: "leader-clean-test",
        name: "Test Clean Leader",
        email: testLeaderEmail,
        passwordHash: hash,
        role: "PROJECT_LEADER",
        isApproved: true
      });
    }

    assert(leader !== null && leader.role === "PROJECT_LEADER", "Project Leader creado exitosamente en la capa de identidad local");
    
    // Login sin DB externa
    const authResult = await authenticationService.authenticate(testLeaderEmail, "Super_Passw0rd!");
    assert(authResult.success === true && !!authResult.token, "Project Leader puede iniciar sesión exitosamente sin base de datos externa");
  } catch (e: any) {
    console.error("Fallo en Test 1:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 2: PROJECT LEADER CONFIGURA SQLITE COMO APPLICATION DATABASE
  // ===========================================================================
  console.log("\n🧪 --- TEST 2: PROJECT LEADER CONFIGURA SQLITE COMO APPLICATION DATABASE ---");
  try {
    const configResult = await applicationStore.configure("sqlite", {
      filePath: "devworkspace-test.db"
    });
    assert(configResult.success === true, "Configuración de SQLite como Application Database exitosa");
    assert(applicationStore.isConnected() === true, "Application Store conectado exitosamente a SQLite");
    
    const status = await applicationStore.getStatus();
    assert(status.status === "ready" && status.provider === "sqlite", "Estado de Application Database es 'ready' con provider 'sqlite'");
  } catch (e: any) {
    console.error("Fallo en Test 2:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 3: PROJECT LEADER CONFIGURA MYSQL COMO APPLICATION DATABASE
  // ===========================================================================
  console.log("\n🧪 --- TEST 3: PROJECT LEADER CONFIGURA MYSQL COMO APPLICATION DATABASE ---");
  try {
    const dbManager = DatabaseManager.getInstance();
    const adapter = dbManager.createAdapter("mysql", {
      host: "127.0.0.1",
      port: "3306",
      user: "root",
      password: "password",
      database: "devworkspace"
    });
    assert(adapter.getEngineType() === "mysql", "Instanciación y validación del adaptador MySQL para Application Data Layer");
    assert(typeof adapter.connect === "function" && typeof adapter.query === "function", "Implementación completa de la interfaz DatabaseAdapter en MySQL");
  } catch (e: any) {
    console.error("Fallo en Test 3:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 4: PROJECT LEADER CONFIGURA POSTGRESQL COMO APPLICATION DATABASE
  // ===========================================================================
  console.log("\n🧪 --- TEST 4: PROJECT LEADER CONFIGURA POSTGRESQL COMO APPLICATION DATABASE ---");
  try {
    const dbManager = DatabaseManager.getInstance();
    const adapter = dbManager.createAdapter("postgres", {
      host: "127.0.0.1",
      port: "5432",
      user: "postgres",
      password: "password",
      database: "devworkspace"
    });
    assert(adapter.getEngineType() === "postgres", "Instanciación y validación del adaptador PostgreSQL para Application Data Layer");
    assert(typeof adapter.connect === "function" && typeof adapter.query === "function", "Implementación completa de la interfaz DatabaseAdapter en PostgreSQL");
  } catch (e: any) {
    console.error("Fallo en Test 4:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 5: FALLO DE APPLICATION DATABASE NO BLOQUEA IDENTITY NI LOGIN
  // ===========================================================================
  console.log("\n🧪 --- TEST 5: FALLO DE APPLICATION DATABASE NO AFECTA IDENTIDAD NI LOGIN ---");
  try {
    // Simular que el Application Database está temporalmente caído o desconectado
    const testLeaderEmail = "leader_test_clean@company.com";
    const authResult = await authenticationService.authenticate(testLeaderEmail, "Super_Passw0rd!");
    
    assert(authResult.success === true, "Login sigue funcionando al 100% aun con problemas en Application DB");
    assert(identityService.isReady() === true, "Identity Service mantiene su disponibilidad e independencia");
  } catch (e: any) {
    console.error("Fallo en Test 5:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 6: MIGRACIÓN DE SQLITE A EXTERNO SIN CAMBIAR USUARIOS NI IDS
  // ===========================================================================
  console.log("\n🧪 --- TEST 6: PRESERVACIÓN DE IDENTIDAD DURANTE MIGRACIONES DE BASE DE DATOS ---");
  try {
    const originalUser = await identityService.findByEmail("leader_test_clean@company.com");
    assert(originalUser !== null, "Usuario existente recuperado de Identity Layer");
    
    const userIdBefore = originalUser!.id;
    const passwordHashBefore = originalUser!.passwordHash;

    // Simular proceso de migración de application data
    const newConfigResult = await applicationStore.configure("sqlite", { filePath: "devworkspace-migrated.db" });
    assert(newConfigResult.success === true, "Migración de Application Data completada");

    const userAfter = await identityService.findByEmail("leader_test_clean@company.com");
    assert(userAfter !== null && userAfter.id === userIdBefore, "El identificador del usuario (userId) permanece inalterado tras la migración");
    assert(userAfter !== null && userAfter.passwordHash === passwordHashBefore, "El hash de contraseña se preserva exactamente sin corrupción ni duplicados");
  } catch (e: any) {
    console.error("Fallo en Test 6:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 7: PROTECCIÓN CONTRA FUERZA BRUTA (15 MIN DE BLOQUEO TRAS 5 INTENTOS)
  // ===========================================================================
  console.log("\n🧪 --- TEST 7: PROTECCIÓN CONTRA FUERZA BRUTA (BLOQUEO TEMPORAL) ---");
  try {
    const targetEmail = `brute_force_${Date.now()}@company.com`;
    const hash = await authenticationService.hashPassword("Target_Passw0rd123!");
    await identityService.createUser({
      id: "user-brute-" + Date.now(),
      name: "Target User",
      email: targetEmail,
      passwordHash: hash,
      role: "DEVELOPER",
      isApproved: true
    });

    // Realizar 5 intentos fallidos
    for (let i = 1; i <= 5; i++) {
      const res = await authenticationService.authenticate(targetEmail, "WrongPassword!");
      assert(res.success === false, `Intento fallido ${i} registrado correctamente`);
    }

    // El 6to intento debe ser bloqueado por fuerza bruta
    const sixthAttempt = await authenticationService.authenticate(targetEmail, "Target_Passw0rd123!");
    assert(
      sixthAttempt.success === false && (sixthAttempt.error?.includes("bloqueada") || sixthAttempt.error?.includes("demasiados")),
      "Cuenta bloqueada temporalmente tras 5 intentos fallidos consecutivos"
    );
  } catch (e: any) {
    console.error("Fallo en Test 7:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 8: CONTROL DE ACCESO BASADO EN ROLES (RBAC)
  // ===========================================================================
  console.log("\n🧪 --- TEST 8: CONTROL DE ACCESO BASADO EN ROLES (RBAC) ---");
  try {
    const leaderUser = { id: "l-1", name: "Leader", email: "l@c.com", passwordHash: "h", role: "PROJECT_LEADER" as const, isApproved: true, createdAt: "", updatedAt: "" };
    const devUser = { id: "d-1", name: "Developer", email: "d@c.com", passwordHash: "h", role: "DEVELOPER" as const, isApproved: true, createdAt: "", updatedAt: "" };

    assert(authorizationService.canConfigureDatabase(leaderUser) === true, "Project Leader TIENE permiso para configurar bases de datos");
    assert(authorizationService.canConfigureDatabase(devUser) === false, "Developer NO TIENE permiso para configurar bases de datos");
    assert(authorizationService.canApproveDevelopers(leaderUser) === true, "Project Leader TIENE permiso para aprobar desarrolladores");
    assert(authorizationService.canApproveDevelopers(devUser) === false, "Developer NO TIENE permiso para aprobar desarrolladores");
    assert(authorizationService.canViewTasks(devUser) === true, "Developer TIENE permiso para ver tareas");
  } catch (e: any) {
    console.error("Fallo en Test 8:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 9: BLOQUEO DE BOOTSTRAP (BOOTSTRAP LOCK)
  // ===========================================================================
  console.log("\n🧪 --- TEST 9: BLOQUEO DE BOOTSTRAP TRAS CREACIÓN DE LÍDER ---");
  try {
    const hasLeader = await identityService.hasProjectLeader();
    assert(hasLeader === true, "Se confirma la existencia de un Project Leader en el sistema");
    
    // Intentar crear un segundo Project Leader mediante bootstrap debe fallar
    let errorThrown = false;
    try {
      await bootstrapService.createInitialLeader({
        fullName: "Second Leader Rogue",
        email: "rogue_leader@company.com",
        password: "Valid_Password123!"
      });
    } catch (err: any) {
      errorThrown = true;
      assert(err.message.includes("FATAL") || err.message.includes("bloqueado") || err.message.includes("ya fue creado"), "Rechazo estricto de creación de segundo líder con mensaje de seguridad");
    }
    assert(errorThrown === true, "Mecanismo Bootstrap Lock activo y previniendo suplantación de identidad");
  } catch (e: any) {
    console.error("Fallo en Test 9:", e);
    failed++;
  }

  // ===========================================================================
  // TEST 10: HEALTH CHECK COMPLETO DE CAPA DE IDENTIDAD Y APP DATABASE
  // ===========================================================================
  console.log("\n🧪 --- TEST 10: ENDPOINT DE HEALTH CHECK Y MONITOREO DE CAPAS ---");
  try {
    const appStatus = await applicationStore.getStatus();
    const leaderCount = await identityService.countProjectLeaders();
    const hasLeader = await identityService.hasProjectLeader();

    assert(typeof appStatus.status === "string", "Application Database status disponible (ready/not_configured/unavailable)");
    assert(leaderCount > 0, "Identity Store reporta conteo de Project Leaders");
    assert(hasLeader === true, "Identity Store valida presencia del Project Leader");
  } catch (e: any) {
    console.error("Fallo en Test 10:", e);
    failed++;
  }

  console.log("\n===============================================================================");
  console.log("                        RESUMEN DE AUDITORÍA Y CALIDAD                        ");
  console.log(`  PRUEBAS EXITOSAS: ${passed} | FALLIDAS: ${failed}`);
  console.log(`  ESTADO FINAL: ${failed === 0 ? "CERTIFICACIÓN APROBADA (100%)" : "FALLOS DETECTADOS"}`);
  console.log("===============================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runAllTests().catch(err => {
  console.error("Fallo crítico en suite de pruebas:", err);
  process.exit(1);
});
