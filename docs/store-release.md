# FamCircle: store release kit

Everything to paste into App Store Connect and Google Play Console. The App Store text also lives in `store.config.json` (uploaded with `eas metadata:push`).

## Links (both stores)

| | |
|---|---|
| Privacy policy | https://www.famcircle.in/privacy |
| Terms | https://www.famcircle.in/terms |
| Support | https://www.famcircle.in/support |
| Account deletion (Play asks for this) | https://www.famcircle.in/delete-account |
| Contact email | support@bandicoventures.com |

## Reviewer sign-in (both stores)

- Phone: `6000000001`
- Code: set as `REVIEW_CODE` in Vercel production settings; never texted.
- Demo family to join: invite code `REVU26` ("The Sharma Family": Priya, Arjun and Meera in Hyderabad; places, posts, replies and plans; valid until 31 Dec 2027). The demo people use 6000000002-4 and can't sign in.
- Paste the review notes from `store.config.json → apple.review.notes` into Play's "App access" section as well.

## Google Play listing

- **App name:** FamCircle: Family Locator
- **Short description (80 chars max):** See your family got home safe, and share the little moments of the day.
- **Full description:** the same as `apple.info.en-US.description` in `store.config.json`.
- **Category:** Lifestyle (alternative: Parenting)
- **Graphics:** a 512×512 icon, a 1024×500 feature graphic, and 2–8 phone screenshots.

## Play: Data safety form

Data is encrypted in transit: **Yes**. Users can request deletion: **Yes** (in the app, plus the web link above). No data is shared with third parties; service providers processing data on our behalf don't count as sharing.

| Data type | Collected | Purpose | Optional? |
|---|---|---|---|
| Location: precise and approximate | Yes | App functionality | Yes (sharing can be turned off) |
| Personal info: name | Yes | App functionality, account management | No |
| Personal info: phone number | Yes | Account management | No |
| Photos | Yes | App functionality | Yes |
| Audio: voice recordings | Yes | App functionality | Yes |
| Messages: other in-app messages (posts, replies) | Yes | App functionality | Yes |
| Calendar: events (family plans) | Yes | App functionality | Yes |
| Device or other IDs (push token) | Yes | App functionality | No |
| App info and performance | No | | |

- **Ads:** none.
- **Target audience:** 18+ as account holders, so the app is not in the Families programme. Children use it with a parent in the same circle.
- **Content rating questionnaire:** answer "Yes" to user-generated content and sharing location with other users; answer "No" to everything else.

## Play: background location declaration

- **Feature:** "Arrival and departure alerts for family places, and live family location."
- **Why background access is needed:** FamCircle tells a family when a member arrives at or leaves a saved place, such as Home or School, and keeps their position current on the family map, including when the app is closed. Without background access these alerts only work while the app is on screen, which defeats their purpose.
- **Video (30 s screen recording):** open the Circle tab, add a place, show the in-app explanation, choose "Allow all the time", then show the arrival alert.

## App Store: App Privacy questionnaire

Data linked to the user, not used for tracking: precise location, name, phone number, photos, audio, other user content (posts, replies), and device ID (push). The only purpose for each is App Functionality.

## Release steps

1. Make the production builds: `eas build --profile production --platform ios` and `--platform android` (the Android one is an AAB).
2. **iOS:** `eas submit -p ios --profile production`, then `eas metadata:push`. In App Store Connect: upload screenshots, fill in App Privacy, pick the build, and submit for review.
3. **Android:** create the app in Play Console and upload the first AAB by hand to Internal testing. Then fill in Data safety, content rating, target audience, the background location declaration and App access. Promote to Production; a personal developer account needs a 14-day closed test with 12 testers first.
4. Every update after that ships over the air with `eas update --branch production`.
