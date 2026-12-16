// Loads the repo-root .env, then apps/api/.env (which wins). Import this before anything else.
import { config } from "dotenv";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const rootEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
const apiEnv = fileURLToPath(new URL("../.env", import.meta.url));

if (existsSync(rootEnv)) config({ path: rootEnv, quiet: true });
if (existsSync(apiEnv)) config({ path: apiEnv, override: true, quiet: true });
