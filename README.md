<p align="center"><img src="icon-512.png" alt="Tuduś" width="110"></p>

<h1 align="center">Tuduś</h1>

<p align="center"><b>plan, do, done.</b></p>

<p align="center"><i>Pronounced <b>TOO-doosh</b> (Polish: /ˈtu.duɕ/). It sounds like “to-do”, plus an affectionate Polish ending.</i></p>

A small, offline-first daily task planner you install on your phone. No account, no server, no tracking: everything lives in your phone's browser storage.

It is built around one idea: **do today's tasks, then look back at how it went.**

> The interface is available in **Polish and English**. On first launch the app asks which language to use (it suggests your phone's language), and you can change it later in Settings. Your own data (task titles, list names, reasons) is never translated. This README uses the English labels.

## Features

- **Four views per list:** *To do* (backlog), *Today* (the day's plan), *Done* and *Statistics*.
- **Separate lists:** for example Private and Work, each with its own tasks, history and statistics, and its own colour. Add, reorder, rename, recolour or delete lists in Settings (deleting asks for confirmation and removes the list's data). The list switcher at the top always opens *Today* and shows how many tasks are open in each list.
- **Tasks** have a short title, an optional long description (expands on tap), an optional time, an *important* flag and optional repetition (daily or chosen weekdays).
- **Scheduled tasks:** a one-off task can have a date from which it moves to *Today* by itself. Until then the date is shown on the task in *To do*. It is not a deadline: nothing is highlighted or overdue.
- **Steps / shopping lists:** a task can have steps, for example a shopping list or the stages of a job. Tick them off, add or rename them, and set their order (ticked steps sink to the bottom). Coins and history count the whole task once. A repeating task keeps its steps as a template and every day starts with a fresh, unticked copy.
- **Ideas:** a notepad next to the backlog for things you are only thinking about. Switch between **Tasks** and **Ideas** at the top of *To do*. An idea is a task in a resting state: it keeps all its fields (description, steps, repetition...) but does nothing until you move it to *To do*; you can also move a task back to ideas. Ideas are kept per list and never affect coins or statistics.
- **Data cleanup (optional):** *Settings → Data cleanup* lets you keep full detail for only the last 2, 3 or 4 weeks. Older entries become weekly statistics per list (done, failed, postponed, coins, and failures grouped by reason and task title), and finished tasks that no longer have a history entry are removed. The 8-week chart and *Statistics* look the same before and after, and the database stops growing (in a simulation of two heavy years: about 3.6 MB down to about 0.15 MB). Cleanup is off by default. The first time you turn it on you see a preview and a backup file is saved first; afterwards it runs automatically once a day. Failures without a reason stay open for you to fill in for 8 weeks, then they move to *No reason chosen* in the statistics. Cleanup cannot be undone, but the backup can be restored. The data schema is now 3 (older backups still load).
- **Pause (holiday, illness, a trip):** *Settings → Pause* sets a date range, for all lists or only some. During a pause repeating tasks and dated tasks are not added to *Today*, and expiring tasks no longer cost coins (one-off tasks carry over to the next day, daily copies of repeating tasks just disappear). Right after you save a pause you get a list of the dated tasks that fall inside it, and for each one you can leave it, change its date, remove the date or cancel it (to the archive). Tasks you leave land in *Today* after the pause marked “overdue · date”. A pause can be ended early with *End now*. Weeks with pause days show as a dashed bar in *Done* and are not compared with the previous week. You can still send a repeating task to *Today* by hand during a pause.
- **Doodle of the day:** once a day, right after the start screen (and after the “you lose coins” window, if there is one), a small isometric voxel scene appears: someone at work (miner, blacksmith, archaeologist, angler, reading owl, treasure dwarf, clerk with a stamp, postman, builder with a jackhammer, sweeping snowman) on a spring, summer, autumn or winter island with its own weather, plus one motivating line built from your own numbers. It disappears after a few seconds or on a tap, and you can see it again in *Settings → Doodle of the day* (the same scene and text for the whole day). The line is picked at random from what is true: yesterday better than the day before, last week better than the week before, or a nudge that says how many more tasks (1–3) would bring you back to your average. Averages count only the days since you first used the app (and skip pause days), and a comparison with a day or week from before your first entry is never praised. During a pause it says to rest. Everything lives in the `doodle/` folder (engine, backgrounds, characters, weather, texts) and is listed in `doodle/manifest.json`, so a new character is one new file plus one line in the manifest. It can be turned off in Settings.
- **List balance:** when you have two or more lists, the top of *Done* shows one bar cut into the colours of your lists. Each slice is how a list is doing compared with **its own** usual pace (the last 7 days against its average over up to 4 full weeks before that, counting only the days since the list was first used and skipping pause days; with fewer than 14 such days the result is marked preliminary, and with fewer than 5 the list gets a tag saying how much history is missing), so a small list is not beaten by a big one just for having fewer tasks. The text says which list is doing best, or that everything is even (within 10 points). A list that is on a pause, or has fewer than 3 tasks a week in its usual pace, gets a small tag with the reason (“pause”, “not enough history” or “too few tasks in a usual week”) instead of a percentage, and with fewer than two comparable lists the bar is replaced by a calm note.
- **Settings in groups:** *Settings* is split into seven collapsible groups: *Lists and reasons*, *Coins and shop*, *Pause*, *Penalty box*, *Appearance and language* (theme, language, doodle and its animation speed together), *Data* (backup, restore and data cleanup together) and *App and diagnostics*. Each group shows a one-line summary while collapsed (for example the age of your last backup, or whether a pause is running), and a group you opened stays open while you change things inside it.
- **Sprint timer:** every task can have a *sprint length* (minutes) and a *break* (minutes, 5 by default) in its settings. The **Sprint** button in the task menu (in *Today* and in *To do*) counts down that time on a dark, battery-friendly screen that asks the phone to keep the screen on; for a task without a length you pick 10/15/25/50 minutes or type your own. When the time is up you hear a beep and feel a vibration (where the device supports it) and the app tells you how much break you are owed (it does not count the break down). A finished sprint adds one step to a task with a counter (for example a Pomodoro task with “4 times a day” and a 50-minute sprint), otherwise it offers *Task done* or *Another sprint*. The sprint screen has a *Hide* button: the sprint keeps running and a small ⏱ timer appears on the task in the list (tap it to bring the screen back). A sprint you stop early is saved with the minutes you actually worked and costs nothing. If the screen was locked or the app closed, the end time is remembered and shown when you come back. Sprints are stored with the data and, like everything else, folded into weekly totals by *Data cleanup*. A web app cannot reliably ring while the phone is asleep, so the app says so when the screen lock could not be held. **Pause:** a Pause button stops the countdown when life pulls you away (the screen may turn off); Resume continues exactly where it stopped, even after an hour or after restarting the app. A paused sprint can be hidden, and a ⏸ mark with the frozen time stays next to the task. Minutes of an interrupted sprint count only the time actually worked.
- **Task form in groups:** the task form is ordered as *Content* (description, long description, steps), *List and importance*, *Date and repeating* (date and time side by side), *Counting* and *Sprint*.
- **Commitments and the penalty box (optional, opt-in):** in the editor of a repeating task you can turn on a *commitment* (marked with a red **!**; it counts from the day you turn it on). Not doing the task by the end of the day, or recording a failure, earns a yellow card (🟨); the second is the last warning (🟨🟨); the third in a row is a red card (🟥): a penalty is drawn from **your own list** (*Settings → Penalty box*, up to 6, empty by default, nothing built in; choose only penalties that are not painful or harmful, you are responsible for them) and the task goes to the **penalty box**. While anything is there the whole app is grey and the doodle is off. It lasts until you do the task, and **every further day without doing it means a new penalty: one per day, however many tasks are in the box**, a different one each day (drawn without repeats until all have come up). Doing the task ends it and normal mode returns at once. The penalty applies the same day and is not ticked off. Postponing is not a failure. A pause freezes counters and penalties. A commitment can be turned off only when its counter is 0, so the way out is doing the task.
- **Reason for postponing:** when you postpone a task (*Postpone to “To do”*) you can type a short reason, e.g. “Tom is on sick leave, check in 2 weeks”. It is shown as a ↷ mark next to the task and, once you expand the task, as a line above the description, both in *To do* and, when the task comes back, in *Today*. You can search *To do* by the reason, and edit or clear it in the task editor. Recurring copies are postponed as before, without a reason.
- **Draw a task for today (on by default):** *To do* should not stand still, but without wearing you out. **Every list draws on its own.** On a list's draw days, if no one-off task of that list came into *Today* by its date, the app draws one task from that list's *To do* and puts it on today (marked 🎲) with a short message. Each list has its own settings in *Settings → Lists and reasons*: **draws per week** (default 3, or none), its own **days of the week** (default Mon–Fri, so a work list can skip weekends while a private one keeps going) and its own **safety limit** (default 5): no draw while that many one-off tasks of the list are already waiting on *Today*. Draw days are planned at the start of the week and spread out (at least a day apart when possible), the plan is shown per list, and the other days are your breather. A task left over from yesterday does not stop the draw unless the limit is reached. Older tasks are more likely to be picked (up to 9× after about 8 weeks). Ideas, recurring tasks, tasks with a future date, tasks with a postponing reason (they wait for someone), tasks postponed in the last 3 days, tasks marked **“Do not draw this task”** (a checkbox in the task editor, shown as ⊘ on the list; meant for things you do “when needed”, like shopping) and lists on pause are never drawn.
- **Keeping the data small:** details (the log of done and failed entries, finished copies of recurring tasks, sprints) older than the number of weeks you choose in *Settings → Data* are folded into weekly statistics. Since 1.31.0 the per-title details inside those weekly statistics are folded too once a week is older than the longest Statistics window (a year), keeping only totals per reason, and finished pauses older than two years are dropped; nothing visible in Statistics changes. The archive can optionally be trimmed too (*Archive: delete tasks older than 12 or 6 months*, off by default, with a confirmation and a count). The same page shows how much browser storage is used.
- **Clearing completed steps:** a task with steps (a shopping list, say) can grow long with bought items. Expand it and press **“Clear completed (n)”** to drop the finished steps and keep the rest; it asks first and is never automatic. When you postpone such a task there is also an unchecked option to remove the completed steps at the same time. The button appears for one-off tasks that have both finished and unfinished steps.
- **Often postponed:** *Statistics* lists tasks postponed at least three times in the chosen period, with a calm hint (small steps, a 10-minute sprint, a concrete time, or letting the task go), and shows how many sprints and minutes you did.
- **Built-in help (works offline):** a **?** button next to the list pills opens a searchable help inside the app (it turns into **←** to go back; switching a tab or list also closes it). Six short learning paths lead from installation (with a QR code you can show to someone else) through the first tasks to repeating tasks, sprints, statistics, skins, the archive, drawing and the optional penalty system; each topic ends with a **Next** button, read topics get a ✓ and the **Continue** button resumes where you stopped. Further topics hold the full reference (all task options, all penalty rules, the map of the Settings, diagnostics), *See also* chips link to optional topics, and everything stays readable in the grey penalty mode. The help loads only when you first open it. Texts live in `help/pl.js` and `help/en.js`, the structure, the learning paths and the author's addresses in `help/map.js`; a topic can be opened directly from any place in the app with `data-a="hlp" data-topic="id"`.
- **Accessibility:** text and accent colours meet WCAG 2.2 AA contrast in all three skins (light and dark), the current tab and list are exposed to screen readers (`aria-current`, `aria-pressed`), short messages are announced by a live region, keyboard focus is visible, check boxes are at least 24 px and the layout survives large system fonts. `tools/check.py` verifies the skin colours, `tools/a11y.test.mjs` the ARIA states and `tools/a11y.mjs` (optional) scans the real screens in a browser.
- **Flow Zone:** a **✦** button on the left of the list pills opens a personal space for short notes about what helps you get things done ("I do well when…"). The date and time are saved automatically, each note can be edited (typos) or permanently deleted, and the notes are searchable. There are no reminders and no streaks. The list shows 50 notes at a time, and **all notes can be exported to CSV** (comma or semicolon separator, columns `id, date, time, hour, weekday, created_utc, edited_utc, length, text`) for your own analysis. The notes live only on your phone and are part of the backup. The module `flow/flow.js` loads on first use and works offline.
- **Diagnostics:** *Settings → Diagnostics* shows what is installed (app, offline files, server), whether an update is pending or was rejected, storage use, a data consistency check and a recent event log. A dot on the ⚙ icon appears when something needs attention. The log never contains task titles or notes.
- **Daily counters:** a task such as “Drink water” with a target of 8 becomes one card with a **+1** button and a progress bar.
- **Priorities by order:** move tasks up or down, or to the top, in today's list. Important tasks enter the list below the other important ones. In *To do*, new one-off tasks go to the top and repeating or scheduled ones to the bottom; rearrange them freely with **order**.
- **Failures with reasons:** mark a task as a failure and pick a reason from your own list. You choose the order of the reasons and can rename or delete them in Settings. See your most common reasons in *Statistics* for the last 4 weeks, 13 weeks or a year, and tap a reason to see which tasks you fail or postpone because of it.
- **Quick add:** a field at the bottom of *To do* and *Today* adds a task with just a title; **more** opens the full form.
- **Coins and a shop:** every completed task earns coins (+2 by default) and every failure costs one (−1). Postponing and cancelling cost nothing, and the balance never drops below zero. A small spinning-coin animation (the round logo) celebrates each reward, and a grey coin marks each loss. Spend coins on rewards you define yourself (a cinema evening, a restaurant...) in the shop, with no credit. Rates and rewards are set in Settings, and rewards are always listed from the cheapest.
- **Undo:** a toast with **Undo** appears after every completed task.
- **Progress:** weekly done count, comparison with the same days of the previous week, and an 8-week chart.
- **Works offline** after the first load, with **backup and restore** of all data to a JSON file.

## Install (Android)

1. Put the files of this repository in a **public** GitHub repository (files in the root, not in a subfolder; the `lang` folder stays a folder).
2. In the repository open **Settings → Pages**, set **Source: Deploy from a branch**, **Branch: main**, folder **/ (root)**, then **Save**.
3. After a minute or two the page is available at `https://<your-login>.github.io/<repository-name>/`.
4. Open that address in **Chrome** on your phone, tap **⋮ → Install app** (or *Add to Home screen*).
5. Always start the app from the home screen icon.
6. Optional check: open the app once with a connection, enable airplane mode, open it again. It should work.

**iPhone:** open the address in Safari, tap *Share → Add to Home Screen*.

Do not rename the repository after installing: a new address is a new, empty app for the phone.

## Using the app

| Where | What you do |
|---|---|
| **To do** | Add tasks, tap a task to expand it, tap **To today** to move it to today, use **order** to rearrange the list. Switch to **Ideas** for things you may or may not do; **To ideas** and **To do** move items between the two. |
| **Today** | Tap **✓ done** when finished. Tap a task to reveal **Failure**, **Postpone to “To do”** and **Edit**. |
| **Done** | Review this week, compare with earlier weeks, **Undo** a completed task, see your coin balance and open the **Shop**. |
| **Statistics** | Most frequent failure reasons for the chosen period (4 weeks, 13 weeks or a year; periods are whole calendar weeks starting on Monday). Tap a reason to see the tasks behind it: how many times, whether postponed (↩) or failed (✗), and when last. |
| **⚙ Settings** | Lists (colour, order, rename, delete), failure reasons (order, rename, delete), coin rates and shop rewards, archive, language, backup and restore. Tap a row to reveal its actions. |

Tips:

- Unfinished tasks stay on today's list until you finish, fail or postpone them. Tasks with a counter, or with *Stays on the list if not done that day* switched off, expire at midnight and are recorded as a failure.
- Add a task fast from the field at the bottom of *Today* or *To do*, and use **more** for the full form.
- Tap a task's title to read its description.
- **Postponing** a task from *Today* asks until when. No date is the default; pick tomorrow, in 2 days, in a week or any date, and the task returns to *Today* on that day (it waits in *To do* with its date shown).
- When tasks expire at midnight, the next time you open the app you get a short summary of what expired and how many coins it cost, with an **OK** button.

## Your data

Data is stored only in the browser storage of the installed app, on that one device.

- Use **Settings → Save a backup** from time to time. The app reminds you after 14 days.
- Back up **before** changing phones, clearing browser data, uninstalling the app or changing the site address.
- **Restore a backup** replaces all current data with the backup file.
- Clearing Chrome's site data deletes your tasks.

## Updating

Upload the new files over the old ones (same names) and commit. Next time you open the app, it shows **New version available**; tap **Refresh**. Your data is kept.

If an update does not arrive, open **Settings → Diagnostics → Check for updates**. It compares the app, the offline files and the server. **Clear offline files and download again** repairs a stale install without touching your tasks, and **Copy report** gives you a privacy-safe text (no titles, no notes) to share when you ask for help.

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole app (HTML, CSS, JavaScript) |
| `sw.js` | Service worker: offline cache, update handling |
| `manifest.json` | Install metadata (name, icons) |
| `lang/pl.js`, `lang/en.js` | Interface texts, one file per language (keep the `lang` folder) |
| `help/` | Built-in help: `help.js` (viewer), `map.js` (topic order, groups, author's addresses), `pl.js`, `en.js` (texts), `qr.js` (QR code library, see `THIRD-PARTY.md`) |
| `flow/` | Flow Zone module (`flow.js`, loaded on first use) |
| `doodle/` | Doodle of the day (see the feature description above) |
| `LICENSE`, `THIRD-PARTY.md` | MIT licence of Tuduś and licences of third-party components |
| `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | App icons (the maskable one is a full-bleed version for Android) |

## Versioning

The version is set in two places that must always match: the `V` constant in `index.html` and the cache name in `sw.js`. Data has its own schema version (stored in the backup file) so that older backups can be migrated. Tag each release on GitHub (`v1.14.1`, ...).

## Languages

Interface texts live in `lang/pl.js` and `lang/en.js`: each file maps a source text (written in Polish) to the text shown in that language. The app uses one language at a time; the choice is stored on the device and is not part of the backup file. To add a language, copy `lang/en.js` to `lang/xx.js`, translate the values, add a `<script src="lang/xx.js">` line next to the others in `index.html`, add the file to the list in `sw.js` and add an option to the language selector (`id=lg`) in the settings view. The help has its own texts: also copy `help/en.js` to `help/xx.js`, translate it and add the file to the list in `sw.js`.

## Local development

Service workers need `localhost` or HTTPS, so do not open `index.html` by double-clicking. Run a static server in the project folder:

```
python -m http.server
```

then open `http://localhost:8000` and use the browser's device toolbar (Ctrl+Shift+M in Chrome) to preview a phone screen.

## Privacy

No network requests are made, no analytics, no accounts. The only thing leaving your phone is a backup file that you choose to save and share.

## License

Tuduś is open source under the **MIT license** (see `LICENSE`): you may use, copy, modify, publish and distribute it, including your own versions, as long as you keep the copyright notice and the license text. Created by Piotr Majewski together with Claude (Anthropic). Third-party components are listed in `THIRD-PARTY.md`.

Source and bug reports: https://github.com/rtoip-ikswejam/tudus
