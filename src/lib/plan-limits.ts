/** What a plan buys. -1 means unlimited. Kept apart from the Stripe SDK so pages can import it. */
export const PLAN_LIMITS = {
  FREE: { sensors: 1, eventsPerSensorPerDay: 2_000, members: 2, retentionDays: 7 },
  STARTER: { sensors: 3, eventsPerSensorPerDay: 10_000, members: 5, retentionDays: 30 },
  PRO: { sensors: 10, eventsPerSensorPerDay: 20_000, members: 15, retentionDays: 90 },
  BUSINESS: { sensors: 50, eventsPerSensorPerDay: 50_000, members: 50, retentionDays: 365 },
  ENTERPRISE: { sensors: -1, eventsPerSensorPerDay: -1, members: -1, retentionDays: -1 },
} as const;
