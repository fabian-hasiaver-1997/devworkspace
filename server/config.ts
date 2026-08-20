import dotenv from "dotenv";

dotenv.config();

const nodeEnv = process.env.NODE_ENV || "development";
const isProduction = nodeEnv === "production";

if (isProduction) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === "devworkspace_jwt_secret_key_2026") {
    console.warn("[SECURITY WARN] JWT_SECRET environment variable is using default secret in production mode.");
  }
  if (!process.env.ENCRYPTION_KEY || process.env.ENCRYPTION_KEY === "devworkspace_default_master_encryption_key_2026") {
    console.warn("[SECURITY WARN] ENCRYPTION_KEY environment variable is using default secret in production mode.");
  }
}

export const config = {
  port: 3000,
  nodeEnv,
  isProduction,
  isDesktop: process.env.DEVWORKSPACE_DESKTOP === "true",
  allowedOrigin: process.env.ALLOWED_ORIGIN || "*",
  jwtSecret: process.env.JWT_SECRET || "devworkspace_jwt_secret_key_2026",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "24h",
  encryptionKey: process.env.ENCRYPTION_KEY || "devworkspace_default_master_encryption_key_2026",
  saltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || "10", 10),
  db: {
    provider: (process.env.DB_CONNECTION || process.env.DB_PROVIDER || "json").toLowerCase(),
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT || "3306", 10),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    name: process.env.DB_NAME || "devworkspace",
  },
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    user: process.env.SMTP_USER || "",
    password: process.env.SMTP_PASSWORD || "",
    from: process.env.SMTP_FROM || process.env.SMTP_USER || "no-reply@devworkspace.local",
  },
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  appUrl: process.env.APP_URL || "",
  slack: {
    botToken: process.env.SLACK_BOT_TOKEN || "",
    appToken: process.env.SLACK_APP_TOKEN || "",
    signingSecret: process.env.SLACK_SIGNING_SECRET || "",
  },
};

