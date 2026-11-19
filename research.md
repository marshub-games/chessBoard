# UI redesign decisions

- The frequent interaction is selecting a column, so the board remains the dominant central object.
- The former timer was detached below the board; it now shares the top toolbar with pause and title.
- Scores now use equal-width cards and a centered VS badge to make the competition state scannable.
- The turn indicator remains directly above the board because it is the only state needed before each move.
- Home stamina and the start action are grouped into one bottom dock with matching widths.
- Pause actions use one primary row, one two-column secondary row, and one exit row.
- Existing backgrounds, color identity, stamina rules, pause behavior, and gameplay logic are preserved.
- The timer sits below the board so the top bar contains only navigation and identity.
- The VS badge was removed; the two score cards use a 16 px center gap and their outer edges align exactly to the 664 px board.
- Turn status keeps only its dot and text, without a panel background, to reduce the number of stacked cards.

Risk: very tall devices continue using the capped top anchor while bottom controls respect the bottom safe area.

## Campaign progression

- Ship 10 normal matches first. AI search depth increases from 1 to 5; each pair starts with the player, then the CPU. All levels preserve the 6×7 gravity board and four-in-a-row rules.
- The level page uses a single continuous vertical list, one 664×136 card per row with a 16 px gap. The title, completion count and stamina stay above the clipped scrolling region. No pages or chapter tabs.
- Only a player victory clears a level and unlocks its successor. Defeats and draws offer retry. Cleared levels remain replayable; local storage preserves progress after restarting.
- Entry, retry and next-level each cost 2 stamina. Browsing and returning home are free; insufficient stamina blocks entry and shows the recovery countdown.
- Keep the existing English UI and blue/cyan/red/yellow palette. The campaign HUD replaces session win counters with the level number/name. Results expose a primary next/retry action and a secondary level-list action.
- Touch movement cancels button activation so scrolling across a play button cannot spend stamina accidentally.
- Cleared levels use a green number badge and Replay action without a repeated small caption under the button.
- Puzzle positions, star scoring, rewards and timed challenges are deferred until normal campaign difficulty has been playtested.

Validation: TypeScript check and 14 logic checks pass. The generated web build was exercised at 720×1280 and 390×844: native touch scrolling, drag cancellation on Play, reaching level 10, entry cost, an actual winning drop, successor unlock, CPU-first next match, loss/retry, persistence after reload, locked/insufficient-stamina rejection, quick match and final-level completion. Browser runtime reported no errors. Creator CLI still exits with its existing project.log permission/engine fallback warnings, but reports the web build finished and emits the working artifact.

Temporary playtest: all levels are now accessible through `TEMP_UNLOCK_ALL_LEVELS`. Completion remains an explicit set of actual victories, including out-of-order wins. Disabling the flag restores sequential access. Finishing level 10 alone does not report the entire campaign cleared.
