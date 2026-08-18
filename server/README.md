# Wait 'n Bite vision proxy

The one piece of Wait 'n Bite that genuinely has to run on a server.

## Why this exists

A model API key cannot ship inside a mobile app. Anything in the bundle can be
extracted from the IPA/APK and spent by someone else, and there is no client-side
trick that fixes it — obfuscation, certificate pinning and "hidden" constants all
lose to a determined person with ten minutes. So the key lives here, and the app
authenticates as its own user instead.

Having a server also makes two things honest that the app cannot enforce alone:

- **The free-scan quota is counted in Postgres**, not on the device. A counter the
  client owns is a counter the client can reset.
- **Pro is checked before we spend money**, from `app_metadata` written by the
  RevenueCat webhook — not from anything the client claims.

Everything else in Wait 'n Bite (forecasting, logging, weight tracking, barcode
lookup) runs on device and needs no server at all.

## Request flow

```
app ──POST /vision (multipart image + Bearer token)──▶ worker
                                                       │ 1. verify token with Supabase
                                                       │ 2. consume_ai_scan() — atomic quota
                                                       │ 3. call Claude with a tool schema
                                                       │ 4. validate the model's output
                                                       ▼
                                   { items[], label, confidence, engine }
```

Responses map straight onto `HttpVisionService` in the app, so the client needs
no knowledge of the model behind it.

| Status | Meaning | App behaviour |
|---|---|---|
| 200 | Items detected | Shows the review screen |
| 401 | No/expired token | Prompts sign-in |
| 402 | Free scans exhausted | Opens the paywall |
| 413 / 415 | Image too big / wrong format | Error, offers text entry |
| 422 | Nothing recognisable | Error, offers text entry |

## Deploy

```bash
cd server
npm install

# Secrets — never committed
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put SUPABASE_SERVICE_KEY

# Set SUPABASE_URL and FREE_SCAN_LIMIT in wrangler.toml, then:
npx wrangler deploy
```

Then point the app at it — `app.json → expo.extra.waitnbite.visionApiBaseUrl` —
and run `supabase/schema.sql` against your Supabase project so `consume_ai_scan`
exists.

Local development: `npm run dev`, with secrets in a `.dev.vars` file.

## Notes

- **Model**: `claude-opus-5`, asked for a tool call rather than free-form JSON so
  the payload arrives structured. The worker still re-validates every field
  (`parseAnalysis`) — a server should never hand a client output it hasn't
  checked, and a well-formed payload can still contain a calorie range that
  doesn't span its own estimate.
- **Cost control**: quota is claimed *before* inference, so a user who is out of
  scans costs nothing. Images are capped at 5 MB.
- **Fails closed**: if the quota table can't be reached the scan is declined
  rather than granted, so an outage can't hand out unlimited free inference.
- The same pattern extends to speech-to-text; the app already sends its token to
  `POST /transcribe` if you add that route.
