# CallSaathi

A voice agent that answers your phone when you can't. It asks the caller what they want in their language, then puts the call through, takes a message, declines it, offers a callback, or ends it as a scam.

This repository is a single-user prototype. Start with these documents:

| Document | What it covers |
| --- | --- |
| [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) | What the product does and why |
| [UX_SPEC.md](./UX_SPEC.md) | The 229 user stories |
| [DESIGN_SPEC.md](./DESIGN_SPEC.md) | Tokens, components and the 60 screens; renders are in `designs/` |
| [TECH_SPEC.md](./TECH_SPEC.md), [ADR.md](./ADR.md) | Architecture and the decisions behind it |
| [SCAFFOLD_PROTOTYPE.md](./SCAFFOLD_PROTOTYPE.md) | The cut-down stack for the prototype |
| [BUILD_PLAN.md](./BUILD_PLAN.md) | The parts, their order and their status |
| [DECISIONS.md](./DECISIONS.md) | Decisions taken during the build, and why |

## What is built

- **Mobile app** (`mobile/`): design tokens in light and dark, the four-tab shell, Home in all its states, Calls (list, call detail, correction sheet), Rules, the You tab with People, Blocked numbers and What Saathi knows, the voice overlay, Do Not Disturb, the guardian card, the put-through screen, setup (onboarding), Tasks, bookings and Reminders, Family (the guardian's side), Senior mode, and Settings. Of the designed surfaces, only the Android quick-settings tile and home-screen widget are not built. It runs on mock data; the other You destinations are placeholders.
- **Backend** (repo root, Go): one binary with config, a logger that withholds call content, a health endpoint, the SQLite store with the seeded demo user, and the rules engine that decides every call's outcome. It does not answer calls yet: telephony, the AI interfaces, the call loop and the app's REST API come next.

## Backend

Requirements: Go 1.27 or later.

```sh
cp .env.example .env   # then set APP_API_TOKEN, HASH_PEPPER, USER_MSISDN
make dev               # runs the server on :3000; http://localhost:3000/healthz
make tunnel            # a Cloudflare quick tunnel, so Exotel can reach this machine
make test              # unit and integration tests
make lint              # go vet and golangci-lint
```

On first run it creates `data/saathi.db` and seeds the one demo user, their contacts and a starting rule from `seed/demo.json`.

| Path | Contents |
| --- | --- |
| `cmd/saathi/` | The binary's entry point |
| `internal/policy/` | The rules engine. Pure functions only: no clock, storage or network. It has the final say on every action |
| `internal/store/` | SQLite access. The only place call content lives |
| `internal/logging/` | The logger. It drops any attribute that would carry call content or a phone number |
| `internal/config/`, `internal/id/`, `internal/phone/`, `internal/httpx/` | Settings from the environment, ids and number hashes, phone-number normalisation, the router |
| `migrations/` | SQL, embedded in the binary and applied at start-up |
| `seed/demo.json` | The demo user |

## Mobile app

An Expo (SDK 58) React Native app. Requirements: Node 20 or later, and the Expo Go app on your phone.

```sh
make mobile-install   # install dependencies
make mobile-check     # lint, format check, type check, tests
make mobile-start     # start the dev server and show a QR code
```

To run it on a phone:

1. Install **Expo Go** from the App Store or Play Store.
2. Put the phone and this computer on the same Wi-Fi.
3. Run `make mobile-start`, then scan the QR code: with the Camera app on iPhone, or from inside Expo Go on Android.
4. If the phone cannot reach the computer, run `cd mobile && npx expo start --tunnel` instead.

In a development build, **long-press the Home tab** to pick a demo state from a list: healthy, first run, broken forwarding, payment lapse, offline, outage, load error, many calls, quiet today, guardian, quiet, three put-through variants, `guardianAlert`, four `family…` states, ten `senior…` states, `paused`, (the senior's three-button app and its full-screen cards), and `onboarding` / `onboardingResume`, which show setup instead of the tabs. The state applies to every tab. Setup and the senior app have no tab bar, so there you long-press the very top edge of the screen to open the same list.

The same list has **Send sample notifications**, which shows one notification of each level.

Setup runs against a simulated phone. To see its unhappy paths: code `000000` is wrong and `999999` has expired; choosing BSNL makes one forwarding code fail; choosing Vi makes the first test call fail.

The microphone opens the voice overlay, which plays a scripted exchange (there is no speech recognition yet); each tap on Home plays the next script. The bell icon at the top right of Home opens the Do Not Disturb sheet.

Expo Go cannot run the app's own native Android code (call screening, forwarding, notification channels). Those parts will need an Expo development build on an Android device; see ADR-009.

| Path | Contents |
| --- | --- |
| `mobile/src/theme/` | Tokens copied exactly from DESIGN_SPEC, and the theme provider. Senior mode is the `senior` scale |
| `mobile/src/components/` | Shared components: `StateLine`, `MicButton`, `DigestCard`, and others |
| `mobile/src/screens/` | Screens, grouped by flow |
| `mobile/src/api/` | The data shapes the app reads, and the mock client |
| `mobile/src/strings.ts` | All user-facing copy |
| `mobile/__tests__/` | Jest tests |

## Secrets

Credentials live in `.env`, which is git-ignored. Nothing secret is committed.
