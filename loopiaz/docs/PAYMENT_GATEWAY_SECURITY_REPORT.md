# 4. Payment Gateway Security Report (Razorpay)

## 1. Architecture & Secret Isolation
- **Backend-Only Secrets**: `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are injected only into [RazorpayPaymentService.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/service/RazorpayPaymentService.java) on the backend. Frontend [PricingPage.jsx](file:///c:/Users/hp/Downloads/loopiaz/frontend/src/components/PricingPage.jsx) receives only the public `razorpayKeyId` from `GET /api/payments/config`.
- **PCI DSS Scope Minimization**: Uses Razorpay hosted Checkout (`checkout.razorpay.com/v1/checkout.js`). Loopiaz never collects, transmits, or stores raw card numbers, CVV, or PINs.

## 2. Server-Side Order Creation, Signature & Gateway Verification
- **Server-Calculated Pricing**: [PaymentController.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/controller/PaymentController.java) computes `amountPaise` and `currency` (`INR`) strictly from `PlanService.PLAN_CATALOG` on the backend (`POST /api/payments/razorpay/order`), ignoring any client-supplied price.
- **HMAC-SHA256 Verification**: `POST /api/payments/razorpay/verify` verifies `HMAC-SHA256(keySecret, razorpay_order_id + "|" + razorpay_payment_id)` using constant-time `MessageDigest.isEqual`.
- **Direct Gateway Cross-Check**: `RazorpayPaymentService.fetchAndValidatePayment` queries `GET https://api.razorpay.com/v1/payments/{id}` to confirm `status` (`captured`/`authorized`), `order_id`, `amount`, and `currency`.
- **No Unverified Plan Activation**: In production (`loopiaz.payments.allow-free-beta=false`), [PlanController.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/controller/PlanController.java) rejects direct activation of paid plans (`402 Payment Required`) and blocks extending active subscription `expiresAt` via `PUT /api/plans/{id}`.

## 3. Webhook Verification, Idempotency & Audit Ledger
- **Webhook Signature Verification**: `POST /api/payments/razorpay/webhook` validates `X-Razorpay-Signature` against raw request body using `webhookSecret` (`401` + `PAYMENT_WEBHOOK_INVALID` alert on failure).
- **Idempotency & Replay Protection**:
  - `Idempotency-Key` header supported on order creation.
  - `payment_transactions` enforces unique `razorpay_order_id` and `razorpay_payment_id`; replay of a different `paymentId` on an already `PAID` order returns `409 Conflict` and logs `PAYMENT_REPLAY_DETECTED`.
  - `payment_webhook_events` records unique `event_id` (`X-Razorpay-Event-Id` or body SHA-256) so duplicate webhook deliveries return `200 OK { duplicate: true }` without double-processing.
