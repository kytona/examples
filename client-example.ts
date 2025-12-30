/**
 * Sentiment402 - minimal paid API client example (TypeScript, single file)
 *
 * What this script demonstrates:
 * - How to call a paid Sentiment402 endpoint: GET /v1/snapshot/global
 * - What happens when the server responds with HTTP 402 Payment Required
 * - How a client signs an x402 payment on EVM (Base mainnet)
 * - How the request is automatically retried with the `X-PAYMENT` header
 * - How to read settlement metadata from the `X-PAYMENT-RESPONSE` header
 *
 * IMPORTANT SAFETY NOTES
 * - This script can spend real funds (USDC) on Base mainnet.
 * - Use a dedicated key with small funds. Never commit your private key.
 *
 * How payment works at a high level:
 * 1) Client makes request (no payment headers).
 * 2) Server responds 402 with details about accepted payment(s).
 * 3) Client builds + signs a payment using its wallet.
 * 4) Client retries the same request with `X-PAYMENT: ...` header.
 * 5) Server returns 200 with `X-PAYMENT-RESPONSE: ...` settlement header.
 *
 * This example uses the legacy "v1 headers" client (`x402-fetch@0.4.2`):
 * - Request payment header:    X-PAYMENT
 * - Settlement response header: X-PAYMENT-RESPONSE
 *
 * Run instructions are in `sentiment402/examples/README.md`.
 */

import "dotenv/config";

import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { decodeXPaymentResponse, wrapFetchWithPayment } from "x402-fetch";

/**
 * Environment variables
 *
 * - SENTIMENT402_EVM_PRIVATE_KEY: EVM private key (0x-prefixed hex) used to sign the x402 payment.
 *   - Example: 0xabc123...
 */
const EVM_KEY_ENV = "SENTIMENT402_EVM_PRIVATE_KEY";

/**
 * A hard safety cap on how much we are willing to pay for ONE request.
 *
 * The paid endpoints in this repo are priced in USDC base units (6 decimals).
 * 0.10 USDC = 100_000 base units.
 *
 * If the server asks for more than this, the client will refuse to pay.
 */
const MAX_PAYMENT = 100_000n; // 0.10 USDC

async function main() {
  const url = "https://sentiment-api.kytona.com/v1/snapshot/global";

  // 1) Create a wallet that can sign EVM payments (Base mainnet).
  //
  // `x402-fetch@0.4.x` expects a viem-style wallet client.
  // The private key NEVER leaves your machine; it only signs the payment.
  const evmPrivateKey = process.env[EVM_KEY_ENV] as `0x${string}`;
  if (!evmPrivateKey) {
    throw new Error(`Missing ${EVM_KEY_ENV}. Set it in your shell before running this example.`);
  }

  const account = privateKeyToAccount(evmPrivateKey);

  const walletClient = createWalletClient({
    account,
    chain: base, // Base mainnet (EVM)
    transport: http(),
  });

  console.log("=".repeat(80));
  console.log("Sentiment402 paid API example");
  console.log("=".repeat(80));
  console.log(`Endpoint: ${url}`);
  console.log(`Wallet:   ${account.address}`);
  console.log(`Chain:    ${base.name} (${base.id})`);
  console.log(`Max pay:  ${MAX_PAYMENT} USDC base units (0.10 USDC)`);
  console.log("=".repeat(80));

  // 2) Wrap `fetch` so it automatically handles 402 + payment + retry.
  //
  // Under the hood, the wrapped fetch does:
  // - Request #1: no payment header
  // - If 402: parse payment requirements from the response
  // - Create + sign payment using your wallet
  // - Request #2: retry same request with `X-PAYMENT: ...`
  const fetchWithPayment = wrapFetchWithPayment(
    fetch, // Use the global Node.js fetch (Node 18+)
    walletClient as any, // v0.4.x expects an older viem wallet type; `any` keeps this example simple.
    MAX_PAYMENT
  );

  // 3) Make the paid request. If the endpoint requires payment, the wrapper will pay and retry.
  const response = await fetchWithPayment(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  // 4) Basic error handling: show status + body for non-200 responses.
  if (!response.ok) {
    const bodyText = await response.text();
    throw new Error(`Request failed (${response.status} ${response.statusText}): ${bodyText}`);
  }

  // 5) Print the endpoint response body.
  const responseText = await response.text();
  let parsed: unknown = responseText;
  try {
    parsed = JSON.parse(responseText);
  } catch (error) {
    // If the response isn't JSON, we fall back to the raw text (which is already in `parsed` via `responseText` above, or simply `responseText`).
    // No action needed; `parsed` will just remain the string if we failed to parse JSON.
    console.debug("Response is not JSON, treating as text.");
  }

  console.log("\n✅ Response body:");
  console.dir(parsed, { depth: null, colors: true });

  // 6) If the server settled a payment, it returns `X-PAYMENT-RESPONSE`.
  // This is useful for debugging and for receipts/audit trails.
  const paymentResponseHeader = response.headers.get("x-payment-response");
  if (paymentResponseHeader) {
    try {
      const settlement = decodeXPaymentResponse(paymentResponseHeader);
      console.log("\n💸 Payment settlement:");
      console.log(`   Payer:   ${settlement.payer}`);
      console.log(`   Network: ${settlement.network}`);
      console.log(`   Tx:      ${settlement.transaction}`);
    } catch (err) {
      console.warn("\n⚠️  `x-payment-response` was present but could not be decoded.");
    }
  } else {
    console.log("\nℹ️  No `x-payment-response` header found (endpoint may be free or already paid).");
  }
}

main().catch((err) => {
  console.error("\n❌ Example failed.");
  console.error(err instanceof Error ? err.stack ?? err.message : err);
  process.exitCode = 1;
});
