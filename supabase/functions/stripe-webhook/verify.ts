import Stripe from "stripe";
import type { VerifiedEvent } from "./webhook.ts";

const cryptoProvider = Stripe.createSubtleCryptoProvider();

// Raw body, async SubtleCrypto HMAC-SHA256, Stripe's default 300 s timestamp tolerance.
// Throws StripeSignatureVerificationError on a missing, malformed, stale or wrong signature.
export async function verifyStripeEvent(
  stripe: Stripe,
  rawBody: string,
  signature: string,
  secret: string,
): Promise<VerifiedEvent> {
  const event = await stripe.webhooks.constructEventAsync(
    rawBody,
    signature,
    secret,
    undefined,
    cryptoProvider,
  );
  return event as unknown as VerifiedEvent;
}
