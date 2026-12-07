# AI Room Concepts and Gmail Delivery

The customer-facing room-concept interaction and the operator send button are optional. They are disabled until local environment variables are configured.

1. Copy `.env.example` to `.env.local` in the project root.
2. Add an OpenAI Platform API key as `OPENAI_API_KEY`. `OPENAI_VISION_MODEL` may be changed if your account uses another image-capable model.
3. For the sending Gmail account, enable Google 2-Step Verification and create an App Password. Put the Gmail address in `GMAIL_USER` and the 16-character App Password in `GMAIL_APP_PASSWORD`.
4. Restart the local server after any `.env.local` change.

The browser never receives either secret. Customer room photos are sent to the AI only after the customer checks the consent box. The customer can request concept revisions with comments, but the app only sends customer email after an operator marks the project `Ready for customer`, saves it, and confirms the manual send action.

Treat all generated images as preliminary visual concepts. They do not verify dimensions, structural conditions, code requirements, swing clearance, or equipment fit.

## Before sharing publicly

The current workspace is designed for local use. Do not expose the operator dashboard or its send endpoint publicly until operator authentication is added. The customer intake can be hosted separately once the operator side is protected.
