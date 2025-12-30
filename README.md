# ⚠️ DISCLAIMER

**This software is for educational purposes only. It involves spending real cryptocurrency (USDC on Base).**

- **Not Financial Advice**: Nothing in this repository constitutes financial, investment, or legal advice.
- **Use at Your Own Risk**: You are solely responsible for your private keys and funds.
- **No Warranty**: This software is provided "AS IS", without warranty of any kind.
- **Potential Loss**: Improper use or bugs could result in the loss of funds. Use a dedicated wallet with minimal funds.

---

# Sentiment402 Client Example (TypeScript)

This repository contains a **minimal, functional** example showing how to call a paid Sentiment402 endpoint and automatically pay via **x402**.

- **Example script**: `client-example.ts`
- **Endpoint called**: `GET https://sentiment-api.kytona.com/v1/snapshot/global`
- **What it does**: makes a request, handles `402 Payment Required`, signs a payment, retries with `X-PAYMENT`, then logs the JSON response + settlement info.

---

## Prerequisites

- Node.js **18+** (Recommended: 20+)
- `pnpm` (or `npm`/`yarn`)
- An **EVM wallet private key** with:
  - A small amount of **ETH on Base** (for gas)
  - Enough **USDC on Base** to pay for the request(s)

**Important:**

- This example will spend real funds. Use a dedicated key with minimal funds. Use at your own risk.
- **Never commit your private keys to Git.**

---

## Setup

1.  **Install dependencies**:

    ```bash
    pnpm install
    # or npm install
    ```

2.  **Configure environment**:

    Copy the example environment file:

    ```bash
    cp .env.example .env
    ```

    Edit `.env` and set your private key:

    ```bash
    SENTIMENT402_EVM_PRIVATE_KEY="0xYOUR_PRIVATE_KEY"
    ```

---

## Run the example

```bash
pnpm start
# or npm start
```

You should see:

- The wallet + network info
- A successful JSON response body for `/v1/snapshot/global`
- A decoded payment settlement receipt (from `X-PAYMENT-RESPONSE`) if a payment was settled

---

## How it works (step-by-step)

### 1. Build the paid endpoint URL

The script calls `GET https://sentiment-api.kytona.com/v1/snapshot/global`.

### 2. Create a wallet

It uses `viem` to create a wallet client for **Base mainnet** using your private key. The key is only used locally to sign the payment.

### 3. Wrap `fetch`

The `wrapFetchWithPayment` function from `x402-fetch` wraps the standard `fetch`. It handles the payment flow:

- Request #1: No payment headers.
- If `402 Payment Required`: Parse payment requirements.
- Create & Sign Payment: Uses your wallet to sign the payment.
- Request #2: Retry with `X-PAYMENT` header.

### 4. Response & Settlement

If successful, the server returns the data and an `X-PAYMENT-RESPONSE` header containing the settlement details (payer, tx hash, etc.).

---

## Troubleshooting

### “It’s spending money - how do I cap it?”

The script enforces a hard cap:
`const MAX_PAYMENT = 100_000n; // 0.10 USDC`
If the server asks for more, the client refuses to pay.

### “Why Base mainnet?”

The Sentiment402 v1 endpoints accept **Base/EVM** payments.

---

## License

MIT
