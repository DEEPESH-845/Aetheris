import { router } from "../trpc";
import { orgRouter } from "./org";
import { simulationRouter } from "./simulation";
import { auditRouter } from "./audit";
import { billingRouter } from "./billing";
import { sensorRouter } from "./sensor";
import { sessionRouter } from "./session";

export const appRouter = router({
  org: orgRouter,
  simulation: simulationRouter,
  audit: auditRouter,
  billing: billingRouter,
  sensor: sensorRouter,
  session: sessionRouter,
});

export type AppRouter = typeof appRouter;
