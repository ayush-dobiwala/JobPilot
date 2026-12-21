// Starts the API server.
import "./env.js";
import { app } from "./app.js";

const port = Number(process.env.PORT ?? 3001);

Bun.serve({ port, fetch: app.fetch });

console.log(`JobPilot API listening on http://localhost:${port}`);
