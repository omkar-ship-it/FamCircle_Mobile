/**
 * Features that are built but switched off for now.
 *
 * DRIVES: driving reports (spotting and recording drives, drive cards on the map, the speed
 * alert setting, "· 14 min drive" on arrivals). Paused 2026-12-30: with the app closed,
 * phones weren't recording drives reliably. Off means the phone doesn't record drives (no
 * "recording your drive" notice, no closer GPS) and nothing about drives is shown. Location
 * sharing and arrival alerts carry on as before. The code is kept; set to true to bring it back
 * (the server has the same switch in FamSpace lib/features.ts).
 */
export const DRIVES = false;
