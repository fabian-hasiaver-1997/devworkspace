import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || process.env.APP_PORT || "3000", 10),
  nodeEnv: process.env.NODE_ENV || "development",
  jwtSecret: process.env.JWT_SECRET || "devworkspace_jwt_secret_key_2026",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "24h",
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
  appUrl: process.env.APP_URL || "http://localhost:3000",
  slack: {
    botToken: process.env.SLACK_BOT_TOKEN || "",
    appToken: process.env.SLACK_APP_TOKEN || "",
    signingSecret: process.env.SLACK_SIGNING_SECRET || "",
  },
};
