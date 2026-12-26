/**
 * Sevalla credentials, read from the environment.
 *
 *   SEVALLA_API_KEY       required, sent as a bearer token
 *   SEVALLA_API_BASE_URL  optional, defaults to https://api.sevalla.com/v3
 */
import { SEVALLA_API_BASE_URL } from "../constants.js";
import { SevallaClientError } from "./client.js";

export interface SevallaConfig {
  apiKey: string;
  baseUrl: string;
}

export function loadSevallaConfig(
  env: NodeJS.ProcessEnv = process.env
): SevallaConfig {
  const apiKey = env["SEVALLA_API_KEY"];
  if (!apiKey) {
    throw new SevallaClientError(
      "NO_API_KEY",
      "SEVALLA_API_KEY is not set. Create a key at https://app.sevalla.com under Settings, API Keys, then set the variable and restart the server."
    );
  }
  return {
    apiKey,
    baseUrl: env["SEVALLA_API_BASE_URL"] ?? SEVALLA_API_BASE_URL,
  };
}
