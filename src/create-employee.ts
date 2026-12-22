import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { loadConfig } from "./config.js";
import { createDb } from "./db/client.js";
import { createEmployee } from "./employees.js";

// Reads the password without echo from a terminal, or from stdin when piped.
// It is never taken from argv or the environment, so it stays out of shell history.
async function readPassword(): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    let data = "";
    for await (const chunk of stdin) data += chunk;
    return data.replace(/\r?\n$/, "");
  }
  process.stdout.write("Password: ");
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  return new Promise((resolve) => {
    let value = "";
    stdin.on("data", function onData(char: string) {
      for (const c of char) {
        if (c === "\r" || c === "\n" || c === "\u0004") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(value);
        }
        if (c === "\u0003") {
          stdin.setRawMode(false);
          process.exit(130);
        }
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    });
  });
}

const username = process.argv[2];
if (!username) {
  console.error("Usage: npm run create-employee -- <username>");
  process.exit(1);
}
const password = await readPassword();
if (!password) {
  console.error("Password must not be empty.");
  process.exit(1);
}

const handle = createDb(loadConfig().databaseUrl);
migrate(handle.db, { migrationsFolder: "./drizzle" });
try {
  const employee = await createEmployee(handle, username, password);
  console.log(`Created employee "${employee.username}" (id ${employee.id}).`);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(message.includes("UNIQUE") ? "That username is already taken." : message);
  process.exitCode = 1;
} finally {
  handle.sqlite.close();
}
