import type { FastifyInstance } from "fastify";
import type { DbHandle } from "../db/client.js";
import { createEmployee, InvalidEmployeeError, UsernameTakenError } from "../employees.js";

export function registerEmployeeRoutes(app: FastifyInstance, handle: DbHandle) {
  app.post("/employees", async (request, reply) => {
    const body = (request.body ?? {}) as { username?: unknown; password?: unknown };
    try {
      const employee = await createEmployee(handle, body.username, body.password);
      return reply.code(201).send(employee);
    } catch (err) {
      if (err instanceof InvalidEmployeeError) return reply.code(400).send({ error: err.message });
      if (err instanceof UsernameTakenError) return reply.code(409).send({ error: err.message });
      throw err;
    }
  });
}
