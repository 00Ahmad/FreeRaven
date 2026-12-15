# Proposed DESIGN.md changes for the UI overhaul

Nothing here is in DESIGN.md yet. Each block shows the current text and the proposed text. Once you approve (or change) them, they go into DESIGN.md as written.

## 1. The opening note (lines 11–13)

Current:

> Older screens don't all follow these rules yet. New and changed UI does. Fix what you touch as you go; don't restyle the app in sweeps, which conflict with everyone else's work.

Proposed:

> Older screens don't all follow these rules yet. New and changed UI does. The app is being redesigned in planned phases (the UI overhaul, `docs/ui-overhaul/design.html`); each phase replaces whole screens at once. Outside that work, fix what you touch as you go and don't restyle screens in sweeps, which conflict with everyone else's work.

## 2. Principle 7 (line 34)

Current:

> 7. **Borrow the feel, never the form.** Another product can inspire the finish. Don't copy its signature parts; build ours.

Proposed:

> 7. **Apple's habits, our identity.** FreeRaven follows the layouts and habits of Apple's own apps: a sidebar, grouped lists, sheets, an Info card, one main action per screen, status in words. It keeps its own bot avatars, raven mascot, name, skins and colour tokens. No Apple logos, icons, fonts, product names or wording.

## 3. Where things go (section 2, lines 39–52)

Current (first paragraph and the header rule):

> The app has three places: the **sidebar** (bots and conversations), the **chat**, and the **bot panel** (everything about one bot). Put new things where they belong instead of adding new places.
>
> - **No new header buttons.** The chat header shows the bot, its model and its screen; Advanced mode's composer shows the model under its field instead. Anything else goes in the bot panel, a menu or the command palette. …

Proposed:

> The app has four places: the **sidebar** (bots, conversations and the tools), the **chat**, the **Info card** (everything about one bot, a department or a room), and **the pane beside the chat** (one at a time: a fork, a side question, a file, an app, Activity, a bot-to-bot talk). Put new things where they belong instead of adding new places.
>
> - **The chat header has the name in the middle, the AI under it, and two buttons:** Info (ⓘ) and New thread (also ⌘T). Clicking the name opens the title menu, which holds everything else about the conversation. No new header buttons. A button that exists only while the conversation has what it shows (its pinned message, a live call, the bot's screen while it works in its browser) is fine.
> - **Each thing lives in one place.** An item appears in one menu, not two or three. Other places link to it. Two exceptions: a right-click menu repeats the items of the card it belongs to (a department, a place), and the phone's ⋯ keeps its rows.
> - **One pane at a time.** The pane beside the chat has one frame and one header (back, title, actions, close). Opening one closes whatever held that side.
> - **Sharing is one Share menu.** Sharing this conversation, sharing the bot, Publish and Invite people are rows in one "Share ›", the same wherever it opens. Where only one kind applies, the row keeps that kind's name (off a team, a bot's right-click shows "Publish ›").
> - **The sidebar starts with the place switcher**, with the place's status in words. The places rail stays behind "Show your computers". A department and a place each have one detail card, opened from its heading.

The rest of section 2 stays: Thread tabs, no count badges, settings for one bot in its Info card (was: bot panel), no new settings, no new asks, bots set themselves up, Simple mode first, don't hide everyday features.

## 4. New rule under section 2: notices

Add:

> - **Notices go to the Inbox.** Updates, offers, news and moves arrive as Inbox items with their buttons; nothing pops up when the app opens. Exceptions: the questions asked at the start (updates, Simple or Advanced), things that block work right now (a sign-in a bot is waiting on), and any place with no Inbox (there, and where there is no update button in the sidebar, a notice shows where it did before).

## 5. New subsection in section 9 (Components): three shapes

Add after the components table:

> **Sheet, popover, pane.** A **sheet** (a dialog attached to the window) is for a decision or a form. A **popover** is for a quick pick, such as the model. A **pane** beside the chat is for something you keep open. Every sheet has a title, Cancel on the left and the main button on the right. Every sheet and pane that needs no message or bot open can also be opened from the command palette (⌘K).

And add rows to the components table:

> | A card in the chat | `AskCard`: who is asking, one line, then the buttons at the end with the main one filled and last; rarer choices under `AskMoreMenu` ("More ▾") |
> | Steps in a flow | The shared numbered dots and "Step N of M"; start-up and sign-in screens use `SetupPage` from `src/components/onboarding/setup-look.tsx` |
> | A pane beside the chat | `BesideAside` with `BesidePaneHeader` from `src/components/beside-pane/` |
> | A detail card | A header (mark, name, status in words), then grouped rows, as the Department info card and the place settings do |

## 6. Section 13 (Simple and Advanced)

Current second exception:

> A second: Advanced mode's composer puts the field on its own line with a footer row under it, and the model and effort picker sits in that footer, next to the + menu both modes share.

Proposed:

> A second: Advanced mode's composer puts the field on its own line with a footer row under it, with the + menu both modes share. The model and effort picker sits under the bot's name in the header in both modes.

And add:

> - **One toggle switches modes**, with the same name as today, easy to find in Settings and the account menu.

And add a third exception, by your call:

> A third, by the owner's call: the Inspector (Activity's Run log, Events and Raw tabs) stays in Simple mode, where it already was.
