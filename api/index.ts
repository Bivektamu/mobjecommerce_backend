import "dotenv/config";

import type { IncomingMessage, Server, ServerResponse } from "http";
import type { Express } from "express";

import connectDB from "../dataLayer";
import { assertEnv } from "../utilities/env";
import { createServer } from "./app";

assertEnv();

type RequestHandler = (req: IncomingMessage, res: ServerResponse) => void;

interface BuiltServer {
  app: Express;
  httpServer: Server;
}

// Vercel may invoke this handler many times in the same process, so the
// database connection and the Apollo server are built once and reused.
let serverPromise: Promise<BuiltServer> | undefined;

function getServer(): Promise<BuiltServer> {
  if (!serverPromise) {
    serverPromise = connectDB().then(() => createServer());
  }
  return serverPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const { app } = await getServer();
  return (app as unknown as RequestHandler)(req, res);
}

async function startLocalServer() {
  const { httpServer } = await getServer();

  await new Promise<void>((resolve) => httpServer.listen({ port: 3000 }, resolve));
  console.log("🚀 Server is ready.");
}

// On Vercel the platform owns the listener and calls the exported handler.
// Locally, `npm run dev` and `npm start` still boot a real server.
if (!process.env.VERCEL) {
  void startLocalServer();
}
