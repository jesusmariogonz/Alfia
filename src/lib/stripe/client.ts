import Stripe from "stripe";

let client: Stripe | null = null;

export function getStripeClient(): Stripe {
  const apiKey = process.env.STRIPE_SECRET_KEY;
  if (!apiKey) {
    throw new Error(
      "STRIPE_SECRET_KEY is not configured. Add it to your .env.local to enable payments.",
    );
  }
  if (!client) client = new Stripe(apiKey);
  return client;
}
