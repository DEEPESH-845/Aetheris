import Stripe from "stripe";

let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (!_stripe) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error("STRIPE_SECRET_KEY is not set");
    }
    _stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      typescript: true,
    });
  }
  return _stripe;
}

/** Self-serve billing stays off until the product has something real to charge for. */
export const isStripeConfigured = () =>
  process.env.NEXT_PUBLIC_BILLING_ENABLED === "true" && Boolean(process.env.STRIPE_SECRET_KEY);

export const PLANS = {
  FREE: { name: "Free", priceId: null, monthlyPriceId: null, yearlyPriceId: null },
  STARTER: {
    name: "Starter",
    monthlyPriceId: process.env.STRIPE_STARTER_MONTHLY_PRICE_ID,
    yearlyPriceId: process.env.STRIPE_STARTER_YEARLY_PRICE_ID,
  },
  PRO: {
    name: "Pro",
    monthlyPriceId: process.env.STRIPE_PRO_MONTHLY_PRICE_ID,
    yearlyPriceId: process.env.STRIPE_PRO_YEARLY_PRICE_ID,
  },
  BUSINESS: {
    name: "Business",
    monthlyPriceId: process.env.STRIPE_BUSINESS_MONTHLY_PRICE_ID,
    yearlyPriceId: process.env.STRIPE_BUSINESS_YEARLY_PRICE_ID,
  },
} as const;

export type PlanType = keyof typeof PLANS;

/** Reverse map of the configured price ids. Unknown ids return null so callers never guess a plan. */
export function mapPriceToPlan(priceId: string | undefined): PlanType | null {
  if (!priceId) return null;
  for (const [plan, config] of Object.entries(PLANS) as [PlanType, (typeof PLANS)[PlanType]][]) {
    if (config.monthlyPriceId === priceId || config.yearlyPriceId === priceId) return plan;
  }
  return null;
}
