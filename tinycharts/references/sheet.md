# A sheet, and the commands

A sheet is four files with one name: `<name>.js` (the drawing and the buttons), `<name>.mmd` (the statechart), `<name>.check.mjs` (the rules) and `<name>.json` (what the check found). `<skill>` is the directory of this skill. Run every command with `bun`, from the project where the sheet goes.

## Start from the template

```
bun <skill>/build/new.mjs <type> <dir>/<name>
```

This copies the example sheet of the type to `<dir>/<name>.*`. A wrong type name lists the three closest names. The command does not overwrite a sheet unless you add `--force`.

## The sheet file

- `SIZE`: optional, `[1400, 1400]` by default. A dense technical sheet can be larger, for example `[2400, 1400]`.
- `ABOUT`: optional, the question the type answers.
- `draw(seed)`: draw the whole sheet. Start with `begin(seed)` and end with `finish()`.
  - Mark each state with `group('data-state="<id>"', …)`. Every state of the `.mmd` needs a mark.
  - Draw the lit look of a state (red ring, `nowTag`, lit pill) inside `<g class="on">` in that group.
- `LOGIC`: the start data, the guards and the effects of the statechart (see The rules).
- `init(ctx)`: add the buttons, and return `{goto(id, play), story, move?, tick?, click?}`.
  - `goto(id, play)`: put the sheet in state `id`. When `play` is true, Play all called it, so animate the move. Otherwise go there at once.
  - `story`: the states in the order of the flow. Play all and the storyboard use it.
  - `move(to, say)`: necessary for a real log. Animate the move to `to`, a result of `ctx.fire`.
  - `tick(t, dt)`: optional background motion, each frame.
  - `click(e)`: optional, a click on the sheet.

The sheet and the kit share one scope. Do not give a sheet helper the name of a kit function (`references/kit.md`), for example `route` or `label`: the sheet's function replaces the kit's.

## ctx

- `ctx.button(text, fn)`: an event button. Four at most.
- `ctx.say(text)`: the result line. `ctx.hint(text)`: the hint line.
- `ctx.no(text)`: refuse a press. Say why in one line. The button shakes.
- `ctx.fire(event, at, v)`: ask the statechart for the result of an event in state `at` with data `v`. It returns `{at, v}`, or `null` when no arrow allows the event. It does not change the sheet. An event name that is not in the `.mmd` is an error.
- `ctx.run([…events])`: a list of `{at, v}`. The first is the start, and one more follows for each event. A refused event is an error.
- `ctx.state(at, v)`: light state `at`. Call it after each redraw. `v` is the data of the state, and make compares it with the statechart.
- `ctx.busy(job)`, `ctx.idle(job)`: the animation lock. The kit motion (`glide`, `hops`, `tween`) calls them for you. Play all waits until no job runs, then holds the step for a moment. A move that does not take the lock is cut short by the next step.
- `ctx.focus(sx, sy, zoom, hold)`, `ctx.follow(on)`: the camera. `follow(true)` keeps the current state in view. Use it on dense sheets.
- `ctx.track(el, w)`: the camera keeps `el` in the middle on each frame, `w` sheet pixels wide. `ctx.track(null)` stops it and leaves the view where it is. `glide` and `hops` call it for you with `follow`.
- `ctx.bubble(sx, sy, text)`, `ctx.hop(el)`: a speech bubble, a small hop.
- `ctx.still`: true on a bare or export page. Do not start timers there.

## The rules

Write the logic one time, in `LOGIC` at the top level of `<name>.js`:

```js
const LOGIC = {
  init: { locked: true },
  guard: { unlocked: v => !v.locked },
  effect: { 'turn the key': v => ({ ...v, locked: !v.locked }) },
};
let AT = 'shut', V = LOGIC.init;
```

- `init`: the data at the start.
- `guard`: one function for each guard name in the `.mmd`. It returns true when the event is allowed.
- `effect`: one function for each event that changes the data. It returns new data and does not change `v`. Start with `...v`, so that data that only the picture uses stays.

A button fires its event:

```js
ctx.button('open', () => {
  const to = ctx.fire('open', AT, V);
  if (!to) return ctx.no('The door is locked. Turn the key first.');
  ({ at: AT, v: V } = to); redraw();
});
```

A sheet that shows many things with one statechart (Catalogue) has a list of start data in `init`, one for each thing. It gives `ctx.state(at, list)` the list of `{at, v}`.

`<name>.check.mjs` reads the sheet with `sheetOf(HERE + '<name>.js', …names)`. It gets `LOGIC` and each constant that you name. Then it calls `check({mmd, ...LOGIC, rules, mutants})` and writes `<name>.json`.

- `rules`: 2–3 rules, each `{rule, says, holds: s => …}`. `s.at` is the state, and the data is on `s`.
- `mutants`: the guards to take away one at a time. The check then shows the shortest path that breaks each rule.

How the check reads the `.mmd`:

- The check starts from `init` and visits every state that the guards let it reach. It has no chance. To show "sometimes the card is declined", give each result its own event, for example `charge card` and `the bank declines`. Both events go to the same choice.
- An event's `effect` runs first. Then the guards of a `<<choice>>` after it read the new data. So `check --> ok: [valid]` after a choice can test what `check` just set.
- `[else]` on a choice arrow is true when no other arrow of that choice is.
- A group state, `state fulfilment { … }`, can have its own arrows. Write the labels of its states inside the block: a state named first at the top level stays out of the group. An arrow into the group goes to the group (`stock_ok --> fulfilment`), and `[*] --> created` inside the block picks the first state. An arrow from the group leaves from every state inside it: `fulfilment --> cancelled: cancel` lets "cancel" happen at each step until the group ends.
- The built-in rule says every arrow can fire. An arrow whose guard is never true breaks it. Use a group state or a choice for "only before X".
- `goto(id)` must set the data of state `id` as well as the picture, because `#state=<id>` and the storyboard open a state with no steps before it.

## Make: check, build, audit

```
bun <skill>/build/make.mjs <dir>/<name>.js -o <dir>/<name>.html [--png <dir>] [--log <log>.jsonl]
```

1. Make runs the check. A broken rule stops it.
2. Make builds one page with the logic panel.
3. Make opens every state without a browser and audits it. It finds text off the sheet, text on text, text past its card, a line through text, a person whose face is hidden, and a state with no mark. Then it plays the story with Play all. Then it presses each event button in each state: one time to the end of the move, and two more times with a move cut short. Last, it presses the buttons 40 times in a mixed order, which is the same for each make. An error gives the line `<sheet>: <state>, press "<button>": error: <message>`.
4. During step 3, make compares the page with the statechart. These lines show a difference:
   - `no event leads from <state> <data> to <state> <data>`: the press did something that no arrow allows. Use the result of `ctx.fire`.
   - `the statechart never reaches <state> with <data>`: `goto` sets data that no path gives. Take the data from `ctx.run`.
   - `ctx.state(at, v) needs the data of the state`: `v` is not in the call.
5. Make prints each problem as `<sheet>: <state>: <problem>`, and exits 1. It prints `ok` when the page is clean.
6. With `--png`, it also writes one PNG for each state of the story.

For the line `face hidden: the person at <x>,<y>`, move the person or the thing in front of the face. If the person is not necessary, remove the person. The point is in sheet pixels. Make looks for hidden faces only in the picture of each state, not during a move.

For the line `past its card`, pass `fit` with the width of the card (`references/kit.md`, text).

Fix every line before you hand the sheet over. Then look at the PNGs, because the audit does not find text on top of a picture. Read the refusals too, because make does not compare a refused press with the statechart.

The PNGs open each state by its id. A state that the story visits many times with different data gives the same picture each time.

## Replay a real log

With `--log <file>`, the page gets the button "Replay the log". The button plays what really occurred, one log line at a time. A line that the statechart does not allow gets a red number at the state where it occurred. A red dashed line goes from there to the state that the log line claims. The list on the left shows each line, and the reason for each refusal.

The file has one JSON object on each line, or one JSON list. It must have the lines of one case only, for example one order. If the file has more cases, filter it first. Make puts the lines in time order.

Write `LOG` at the top level of the sheet:

```js
const LOG = {
  time: 'ts', name: 'event',
  events: {
    'charge.declined': 'the bank declines',
    'email.sent': 'next step > emailed',
  },
};
```

- `time` and `name`: the fields of the log that hold the time and the event name.
- `events`: the event of the `.mmd` for each name in the log. When more than one arrow has the same event, add ` > <state>` to give the state where the log line must end.
- `init` must return `move`.

Make then prints how many lines it allowed and refused, and the reason for each refusal. A refused line is a finding about the process, not a fault of the sheet, so make can still print `ok`. Read the names that are "not in the map": add each one that is a step of the process.

After a refused line, the replay stays in its state. If only the state that the refused line claims allows the next line, the replay goes on from there.

The page gets only the time and the event name of each line. Event names can also be private, so read them before you share the page.

## What if

A sheet with a `SIM` gets the button "What if". The page then plays many cases in 16 seconds. Each case is a dot that moves along the arrows, and the cases that wait stand under their step. Each arrow gets as thick as its number of cases, and the state with the longest queue gets a red frame at the end. When a slider stops, the run plays again with the new number. The arrows must come from `drawFlow` (`references/kit.md`, flow).

```js
const SIM = {
  cases: 1000, noun: 'orders', every: 3,
  source: 'Times from the shop log of November 2026.',
  time: { paying: 0.2, review: [10, 30] },
  odds: { paying: { 'the bank declines': 12 } },
  hands: { review: 2 },
  knobs: [{ text: 'fraud reviewers', of: 'hands.review', min: 1, max: 6 }],
};
```

- `every`: the mean time between two new cases. All times are in minutes.
- `source`: where the numbers come from. The page shows it. If the numbers are not real, say so here.
- `time`: how long a case stays in a state: one number, or `[least, most]`. A state with no entry takes no time.
- `odds`: for each state, how many cases of 100 take an event. The events with no entry share the rest. The guards still decide which events are possible.
- `hands`: how many cases a state can work on at one time. The other cases wait in a queue. A state with no entry has no limit.
- `init`: start data that is different from `LOGIC.init`, for example more stock.
- `knobs`: five sliders at most. `of` is the path to a number in `SIM`. A slider can also have `unit` and `step`.

The model has no working hours, no weekends and no priorities, and it starts with no case in work. Tell the person this before a decision depends on the result. Do not invent numbers that look real: ask the person for them, or take them from a log.

A copy of the template has the `SIM` of the shop. Change it, or delete it. A state name that is not in the `.mmd` is an error.

## Themes

A theme is a JSON file that gives new colours to `PAL` names: `{ "ink": "#22303a", "red": "#cf4457", "paper": "#f5f7f6" }`. Make and build take it with `--theme <file>`. A name that is not in `PAL` stops the build.

- The build changes the colour of a name everywhere on the page: in the kit, the page style, the logos and the sheet. A name that the theme does not give keeps its colour.
- A sheet that writes its own hex for a colour that is not in `PAL` keeps that colour. Make sure that it still looks right with the theme.
- A theme changes colours only. The fonts, the hand-drawn lines and the isometric view stay.
- Keep `paper` light and `ink` dark. The kit draws its highlights and its cards with light colours that are not in `PAL`.
- Keep `red` clear of the other colours, because it marks the current state.

`<skill>/themes/sea.json` is a sample. Look at the PNGs after a make with a theme.

## Pictures

```
bun <skill>/build/export.mjs <page>.html [--sheet <key>] [--state <id> | --story] [--svg] [--png] -o <dir>
```

Make, export and gif run the scripts of the page outside a browser. On macOS a sandbox holds the scripts. On other systems the commands print a warning. Then do not run them on a page from a person that you do not trust. Do not set `TINYCHARTS_SANDBOX=off` for such a page.

The SVG has its fonts in it. The PNG is the sheet at 1:1. A page also opens one state straight away with `<page>.html#state=<id>`.

```
bun <skill>/build/gif.mjs <page>.html [--sheet <key>] [--width 560] [--fps 10] [--max 180] -o <name>.gif
```

The GIF is a recording of Play all, from the first state to the last. It needs `ffmpeg`.

## Technical objects

- `bun <skill>/build/logos.mjs <key…>`: fetch a logo once, into `<skill>/icons/logos/`.
- `bun <skill>/build/icon.mjs <name…>`: write the icon of a technology as SVG and PNG.
- A sheet names a technology in quotes, `tech('Kafka', x, y)`, so that the build puts its logo in the page. A technology that is not in `<skill>/icons/tech.json` goes in that table first.
