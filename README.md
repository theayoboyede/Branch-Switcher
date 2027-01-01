# Branch Switcher

A small panel inside Zoom. Tap a branch name to put that branch on the LED screen.

## Before you start
- The computer connected to the LED runs the Zoom desktop app, version 5.12.6 or newer.
- That computer's Zoom account is host or co-host of the meeting.
- The LED is a second screen: Windows display setting "Extend", and in Zoom
  Settings > General, "Use dual monitors" is on.
- Each branch sets its Zoom name to the branch name.
- At least three participants have video on. Zoom needs this to spotlight.

## 1. Try the look (no Zoom needed)
Open `index.html?demo` in a browser. To do that without a server, run
`python -m http.server 8000` in this folder and visit http://localhost:8000/?demo

## 2. Put it online (free)
1. Sign in to Netlify, then drag this whole folder onto https://app.netlify.com/drop
2. Note your address, for example `https://your-name.netlify.app`

Keep the `_headers` file in the folder. Zoom will not load the page without those headers.

## 3. Register it with Zoom
Sign in at https://marketplace.zoom.us with the SAME Zoom account (or an account in the
same Zoom organisation) as the LED computer. An unpublished app only works there.

1. Develop > Build App > General App. Choose user-managed.
2. Basic information
   - OAuth Redirect URL: `https://your-name.netlify.app/installed.html`
   - Add the same URL to the OAuth allow list.
3. Features > Surface
   - Select Meetings.
   - Home URL: `https://your-name.netlify.app/`
   - Domain allow list: `your-name.netlify.app` and `appssdk.zoom.us`
4. Features > Zoom App SDK > Add APIs, and add all of these:
   getRunningContext, getUserContext, getMeetingParticipants, onParticipantChange,
   onMyUserContextChange, onRunningContextChange, addParticipantPins,
   removeParticipantPins, addParticipantSpotlight, removeParticipantSpotlights,
   getParticipantSpotlights
5. Scopes: add `zoomapp:inmeeting`
6. Local Test > Add App Now, then approve.

Menu names in the Zoom Marketplace change from time to time.

## 4. Use it
Start the meeting, click **Apps**, open **Branch Switcher**.

| Choice | What changes |
|---|---|
| LED (2nd screen) | Only the LED. Branches notice nothing. |
| This screen | Only the operator's main screen. |
| Everyone | Spotlight: every branch sees the chosen video too. |

Keys 1-9 pick a branch, 0 goes back (click inside the panel first).

## Rehearse before a service
This has been tested only against a pretend Zoom. Run a meeting with at least three
devices with video on, and check:
- [ ] The branch list appears.
- [ ] LED mode changes the LED and not the other devices.
- [ ] Switching from one branch to another works.
- [ ] Back to gallery restores the LED. If it does not, choose Gallery on the LED window.
- [ ] Everyone mode changes what the other devices see.

If a button shows "Zoom refused", note the message. If it happens while the account is
co-host, try again as host.
