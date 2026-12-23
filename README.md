# Tinycharts

Tinycharts draws a process as a hand-drawn statechart sheet that a person can click. A sheet is one HTML page. It has an isometric picture on cream paper, event buttons, a status line and a "Show the logic" panel. The panel lists the rules of the statechart, and a search of every path proves them.

The skill has 28 diagram types, for example timeline, flowchart, route map, decision tree and quadrant. Each type has an example sheet in `tinycharts/examples/`. You can export a sheet as SVG, PNG or an animated GIF.

> **Credit.** This project is a fan-made reverse-engineering of [tinycharts by April Zhu](https://april-zhu.com/tinycharts). We made it because we admire the original. The 28 diagram types, their questions and the look of the sheets come from that site. The code here is new, and it does not copy the JS of the original demos. To get the real thing, go to [april-zhu.com/tinycharts](https://april-zhu.com/tinycharts).

`tinycharts/SKILL.md` is the skill for Claude Code. `tinycharts/references/` has one guide for each type, plus `sheet.md` (the sheet contract) and `kit.md` (the drawing functions).

## Examples

Each GIF is a recording of Play all on the example sheet of one type. Open a sheet with `make.mjs` to click the buttons yourself. To record a GIF again, see [Commands](#commands).

<table>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/timeline.gif"><img src="docs/gifs/timeline.gif" alt="Timeline: how long each step takes, to scale" width="100%"></a><br><b>Timeline</b>: how long each step takes, to scale<br><a href="tinycharts/examples/timeline.js"><code>examples/timeline.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/parallel-timeline.gif"><img src="docs/gifs/parallel-timeline.gif" alt="Parallel timeline: jobs that run at once, and meet on time" width="100%"></a><br><b>Parallel timeline</b>: jobs that run at once, and meet on time<br><a href="tinycharts/examples/parallel-timeline.js"><code>examples/parallel-timeline.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/clock.gif"><img src="docs/gifs/clock.gif" alt="Clock: a whole day, round once" width="100%"></a><br><b>Clock</b>: a whole day, round once<br><a href="tinycharts/examples/clock.js"><code>examples/clock.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/time-lapse.gif"><img src="docs/gifs/time-lapse.gif" alt="Time-lapse: one place, changing through the day" width="100%"></a><br><b>Time-lapse</b>: one place, changing through the day<br><a href="tinycharts/examples/time-lapse.js"><code>examples/time-lapse.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/timing-diagram.gif"><img src="docs/gifs/timing-diagram.gif" alt="Timing diagram: each signal, second by second" width="100%"></a><br><b>Timing diagram</b>: each signal, second by second<br><a href="tinycharts/examples/timing-diagram.js"><code>examples/timing-diagram.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/bands.gif"><img src="docs/gifs/bands.gif" alt="Bands: which band a changing level is in" width="100%"></a><br><b>Bands</b>: which band a changing level is in<br><a href="tinycharts/examples/bands.js"><code>examples/bands.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/exploded-view.gif"><img src="docs/gifs/exploded-view.gif" alt="Exploded view: what is inside, layer by layer" width="100%"></a><br><b>Exploded view</b>: what is inside, layer by layer<br><a href="tinycharts/examples/exploded-view.js"><code>examples/exploded-view.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/annotated-scene.gif"><img src="docs/gifs/annotated-scene.gif" alt="Annotated scene: everything happening in one place" width="100%"></a><br><b>Annotated scene</b>: everything happening in one place<br><a href="tinycharts/examples/annotated-scene.js"><code>examples/annotated-scene.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/zoom.gif"><img src="docs/gifs/zoom.gif" alt="Zoom: where it is, from the big picture down" width="100%"></a><br><b>Zoom</b>: where it is, from the big picture down<br><a href="tinycharts/examples/zoom.js"><code>examples/zoom.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/route-map.gif"><img src="docs/gifs/route-map.gif" alt="Route map: where it went, stop by stop" width="100%"></a><br><b>Route map</b>: where it went, stop by stop<br><a href="tinycharts/examples/route-map.js"><code>examples/route-map.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/bubble-diagram.gif"><img src="docs/gifs/bubble-diagram.gif" alt="Bubble diagram: which spaces connect, and how big" width="100%"></a><br><b>Bubble diagram</b>: which spaces connect, and how big<br><a href="tinycharts/examples/bubble-diagram.js"><code>examples/bubble-diagram.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/flowchart.gif"><img src="docs/gifs/flowchart.gif" alt="Flowchart: every step, and where it splits" width="100%"></a><br><b>Flowchart</b>: every step, and where it splits<br><a href="tinycharts/examples/flowchart.js"><code>examples/flowchart.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/decision-tree.gif"><img src="docs/gifs/decision-tree.gif" alt="Decision tree: every answer, and every outcome in view" width="100%"></a><br><b>Decision tree</b>: every answer, and every outcome in view<br><a href="tinycharts/examples/decision-tree.js"><code>examples/decision-tree.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/comic-strip.gif"><img src="docs/gifs/comic-strip.gif" alt="Comic strip: a story, one panel at a time" width="100%"></a><br><b>Comic strip</b>: a story, one panel at a time<br><a href="tinycharts/examples/comic-strip.js"><code>examples/comic-strip.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/cycle.gif"><img src="docs/gifs/cycle.gif" alt="Cycle: a loop, and the one way off it" width="100%"></a><br><b>Cycle</b>: a loop, and the one way off it<br><a href="tinycharts/examples/cycle.js"><code>examples/cycle.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/flow-machine.gif"><img src="docs/gifs/flow-machine.gif" alt="Flow machine: a process built as a machine" width="100%"></a><br><b>Flow machine</b>: a process built as a machine<br><a href="tinycharts/examples/flow-machine.js"><code>examples/flow-machine.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/kanban.gif"><img src="docs/gifs/kanban.gif" alt="Kanban: where each item is, and what is held up" width="100%"></a><br><b>Kanban</b>: where each item is, and what is held up<br><a href="tinycharts/examples/kanban.js"><code>examples/kanban.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/game-board.gif"><img src="docs/gifs/game-board.gif" alt="Game board: what chance decides" width="100%"></a><br><b>Game board</b>: what chance decides<br><a href="tinycharts/examples/game-board.js"><code>examples/game-board.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/sankey.gif"><img src="docs/gifs/sankey.gif" alt="Sankey: where it all goes, and how much" width="100%"></a><br><b>Sankey</b>: where it all goes, and how much<br><a href="tinycharts/examples/sankey.js"><code>examples/sankey.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/funnel.gif"><img src="docs/gifs/funnel.gif" alt="Funnel: how many make it through each stage" width="100%"></a><br><b>Funnel</b>: how many make it through each stage<br><a href="tinycharts/examples/funnel.js"><code>examples/funnel.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/stock-and-flow.gif"><img src="docs/gifs/stock-and-flow.gif" alt="Stock and flow: what fills it, and what drains it" width="100%"></a><br><b>Stock and flow</b>: what fills it, and what drains it<br><a href="tinycharts/examples/stock-and-flow.js"><code>examples/stock-and-flow.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/sequence.gif"><img src="docs/gifs/sequence.gif" alt="Sequence: who says what to whom, in order" width="100%"></a><br><b>Sequence</b>: who says what to whom, in order<br><a href="tinycharts/examples/sequence.js"><code>examples/sequence.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/network.gif"><img src="docs/gifs/network.gif" alt="Network: who reaches whom" width="100%"></a><br><b>Network</b>: who reaches whom<br><a href="tinycharts/examples/network.js"><code>examples/network.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/fishbone.gif"><img src="docs/gifs/fishbone.gif" alt="Fishbone: which causes are ruled in or out" width="100%"></a><br><b>Fishbone</b>: which causes are ruled in or out<br><a href="tinycharts/examples/fishbone.js"><code>examples/fishbone.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/escalation.gif"><img src="docs/gifs/escalation.gif" alt="Escalation: who takes it next, if no one answers" width="100%"></a><br><b>Escalation</b>: who takes it next, if no one answers<br><a href="tinycharts/examples/escalation.js"><code>examples/escalation.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/catalogue.gif"><img src="docs/gifs/catalogue.gif" alt="Catalogue: one set of states, many at once" width="100%"></a><br><b>Catalogue</b>: one set of states, many at once<br><a href="tinycharts/examples/catalogue.js"><code>examples/catalogue.js</code></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="docs/gifs/break-even.gif"><img src="docs/gifs/break-even.gif" alt="Break-even: the point where one option wins" width="100%"></a><br><b>Break-even</b>: the point where one option wins<br><a href="tinycharts/examples/break-even.js"><code>examples/break-even.js</code></a></td>
<td width="50%" valign="top"><a href="docs/gifs/quadrant.gif"><img src="docs/gifs/quadrant.gif" alt="Quadrant: where each one falls on two measures" width="100%"></a><br><b>Quadrant</b>: where each one falls on two measures<br><a href="tinycharts/examples/quadrant.js"><code>examples/quadrant.js</code></a></td>
</tr>
</table>

## Requirements

- [Bun](https://bun.sh) 1.2 or later. All commands use Bun.
- [ffmpeg](https://ffmpeg.org), only for GIF files. On macOS: `brew install ffmpeg`.
- Google Chrome or Chromium, only for the tests. They check the HTML page in a real browser. If Chrome is not in a usual place, set `CHROME` to its path.

## Setup

```bash
git clone <this repo> tinycharts
cd tinycharts
bun install
bun test
```

Run every command from the repo root. Temporary files go in `.tmp/`, which git ignores.

### Use it as a Claude Code skill

Link the skill folder into your skills folder:

```bash
ln -s "$PWD/tinycharts" ~/.claude/skills/tinycharts
```

Then ask Claude Code for a diagram. Some prompts:

- A new subject: "Show how a pull request gets merged, as a tinycharts sheet."
- A type you choose: "Make a tinycharts kanban of our hiring pipeline: applied, screen, interview, offer, hired."
- One example with your content: "Copy `examples/kanban.js` for our support tickets. Keep its layout. Change the columns to new, triage, fix, verify, closed."
- Your colours: "Make the hiring kanban with the `sea` theme." Or: "Make a theme with our colours: ink #1d2b53, red #e4572e, paper #fbfaf7. Then build the sheet with it."

## Commands

| Task | Command |
|---|---|
| See all 28 example sheets on one page | `bun scripts/gallery.mjs -o .tmp/all.html` |
| Start a new sheet from the template of a type | `bun tinycharts/build/new.mjs <type> <dir>/<name>` |
| Check a sheet, build its page, audit every state, press the buttons and compare the page with its statechart | `bun tinycharts/build/make.mjs <dir>/<name>.js -o <dir>/<name>.html [--png <dir>/png]` |
| Replay a real log on the sheet, with the steps that the statechart does not allow in red | add `--log <log>.jsonl` to `make.mjs` (the sheet needs a `LOG` map, see `tinycharts/references/sheet.md`) |
| Run 1000 cases with sliders, and see where the longest queue is | write a `SIM` in the sheet (see `tinycharts/references/sheet.md`), then `make.mjs` as usual |
| Build with other colours (see `tinycharts/themes/`) | add `--theme <theme>.json` to `make.mjs` or `build.mjs` |
| Build a page only, with no checks | `bun tinycharts/build/build.mjs <a>.js [<b>.js ...] -o <page>.html [--logic]` |
| Export SVG and PNG files | `bun tinycharts/build/export.mjs <page>.html [--state <id> \| --story] [--svg] [--png] -o <dir>` |
| Record Play all as a GIF | `bun tinycharts/build/gif.mjs <page>.html [--width 560] [--fps 10] -o <name>.gif` |
| Record the README GIFs again | `bun scripts/gifs.mjs [slug...]` (no slug: all 28 examples, into `docs/gifs/`, plus the site clips in `docs/media/`) |
| Fetch a technology logo | `bun tinycharts/build/logos.mjs <key...>` |
| Run the tests | `bun test` |

Open a page in a browser. `<page>.html#state=<id>` opens one state.

### Examples

```bash
bun tinycharts/build/make.mjs tinycharts/examples/route-map.js -o .tmp/route-map.html --png .tmp/png
```

```bash
bun tinycharts/build/gif.mjs .tmp/route-map.html -o .tmp/route-map.gif
```

On a page with more than one sheet, add `--sheet <key>` to `export.mjs` and `gif.mjs`.

## How the GIF recorder works

`gif.mjs` needs no browser. It runs the page's own scripts on a light DOM ([linkedom](https://github.com/WebReflection/linkedom)) with a virtual clock, and paints the sheet with Skia ([@napi-rs/canvas](https://github.com/Brooooooklyn/canvas)). It keeps the whole sheet in view (the camera does not zoom), presses Play all, and paints one picture for each frame until the story ends. Then ffmpeg makes the GIF with one palette for all frames. `make.mjs` and `export.mjs` use the same page and the same painter.

These three commands run the scripts of the page outside a browser. On macOS they run in a system sandbox (`sandbox-exec`): the page cannot read your files, write outside its output, start other programs or use the network. The sandbox lowers the risk, but do not build a public service on it. On other systems there is no sandbox and the commands print a warning, so use them only on pages that you made or trust. If you already run the commands in a sandbox of your own, set `TINYCHARTS_SANDBOX=off`, because macOS does not start one sandbox inside another. The recorder stops after `--max` seconds (default 180) if the story does not end.

## Layout

```
tinycharts/          the skill
  SKILL.md           instructions for Claude Code
  kit/               the drawing functions (pen, solids, people, text, motion)
  shell/             the page: buttons, camera, status, logic panel
  build/             the command-line tools
  examples/          one example sheet for each type: .js, .mmd statechart, .check.mjs
  references/        one guide for each type, the sheet contract and the kit
  fonts/, icons/     fonts (SIL OFL) and technology logos
tests/               bun tests
scripts/             helper scripts that are not part of the skill
docs/specs/          the design specification
```

## Licence

The code of this repository is under the [PolyForm Noncommercial License 1.0.0](LICENSE). You can use, change and share it for any noncommercial purpose. You cannot use it for a commercial purpose.

`tinycharts/NOTICE.md` lists the third-party parts and their licences. Those parts keep their own licences.
