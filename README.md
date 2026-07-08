# --- Login gate (shared password for the internal support team) ---
APP_PASSWORD=changeme123
# Random long string used to sign the login session cookie. Generate with:
# openssl rand -base64 32
SESSION_SECRET=replace-with-a-long-random-string

# --- Petpooja API (server-side only, never exposed to the browser) ---
PETPOOJA_APP_KEY=
PETPOOJA_APP_SECRET=
PETPOOJA_ACCESS_TOKEN=

# Base URL for Petpooja's API. Confirm this against Petpooja's docs / Postman
# collection for your account before going live — see README "Verify before
# launch" section. This is a placeholder based on Petpooja's publicly
# documented partner API host.
PETPOOJA_API_BASE=https://pos-biz.petpooja.com

# --- Feature flags ---
# Keep this "false" until the automated (API-pull) reconciliation mode is
# built and tested. While false, the UI shows it as "Coming soon" and it
# cannot be triggered even by editing the client.
FEATURE_AUTOMATED_MODE=false

# Same idea for the phone-lookup widget's live Petpooja call — flip to
# "true" once PETPOOJA_API_BASE and the log-search endpoint are confirmed
# against a real account.
FEATURE_LOOKUP_LIVE=false
