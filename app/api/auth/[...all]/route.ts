
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

// Better Auth uses Prisma and PostgreSQL.
// Explicitly use the Node.js runtime.


export const { GET, POST } = toNextJsHandler(auth);
