import { WebClient } from "@slack/web-api";
import { config } from "../../config";

let webClient: WebClient | null = null;
let currentBotToken: string = "";

/**
 * Get or initialize the Slack WebClient instance
 */
export function getSlackWebClient(customToken?: string): WebClient | null {
  const token = customToken || process.env.SLACK_BOT_TOKEN || config.slack.botToken;

  if (!token) {
    return null;
  }

  if (!webClient || currentBotToken !== token) {
    currentBotToken = token;
    webClient = new WebClient(token);
  }

  return webClient;
}

/**
 * Test authentication with the provided Slack Bot Token
 */
export async function testSlackAuth(customToken?: string): Promise<{
  success: boolean;
  botUserId?: string;
  botName?: string;
  teamName?: string;
  teamId?: string;
  error?: string;
}> {
  const client = getSlackWebClient(customToken);
  if (!client) {
    return {
      success: false,
      error: "No se ha configurado el SLACK_BOT_TOKEN en las variables de entorno o configuración."
    };
  }

  try {
    const authRes = await client.auth.test();
    return {
      success: true,
      botUserId: authRes.user_id as string,
      botName: authRes.user as string,
      teamName: authRes.team as string,
      teamId: authRes.team_id as string
    };
  } catch (err: any) {
    console.error("[SlackClient] Auth test error:", err?.message || err);
    return {
      success: false,
      error: err?.message || "Error al autenticar con la API de Slack"
    };
  }
}
