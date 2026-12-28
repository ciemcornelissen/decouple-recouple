# Decouple to Plan, Recouple to Control

**Long Horizon Goal Reaching using a World Model**<br>
Ciem Cornelissen\*, David Vander Mijnsbrugge\*, Pieter Simoens<br>
IDLab, Ghent University – imec<br>
\* Equal contribution, listed alphabetically

[Paper](https://arxiv.org/abs/2612.37544) · [PDF](https://arxiv.org/pdf/2612.37544)

![The robot arm with its planned path drawn on top: the cube is in the bowl, the banana is next](assets/share.jpg)

This repository is the project page and its companion, the [Control Room](lab/index.html). Both are plain HTML, CSS and JavaScript: no build step, packages, remote fonts or analytics. Open `index.html` from disk and everything works, the live controller included. GitHub Pages serves the `gh-pages` branch; `main` holds the same files. If the repository name or owner changes, update the social image address in `index.html`.

## How every clip and number was made

**Scores.** Success rates come from the paper: Tables 1 and 6, the DROID table, the ablations and the perturbation appendix. They live in `assets/numbers.js`. No clip on either page is used as evidence for a rate. SAGE runs beyond its training offset. The public Σ-LeWM checkpoints for Reacher, PushT and Cube saw data that overlaps the evaluation episodes; the planners did not. The ablations were measured with the stall trigger only: Tables 3 and 4 on development seeds, Table 5 on held-out seeds. The precision floor and rank are set per environment.

**Recorded runs.** The drawings of TwoRoom, Reacher, PushT and Cube are redrawn from replays of a diagnostic evaluation with seed 62. We recorded the simulator state and the controller's own tensors: sampled paths, denoising states, predictions, targets, candidate errors, sensitivities. Each run is one file in `assets/runs`. Rendering differs slightly between graphics cards, so a replay can take a different number of frames than an earlier one of the same episode.

**From latent space to a picture.** The controller works in 192 latent coordinates. To draw a latent as a position we fitted a small network (two hidden layers of 128) from latents to simulator state, on 1,500 trajectory segments from the planner's training data. On 100 other segments its root-mean-square error is 0.2 pixels for the TwoRoom agent, 0.8 mm for the Reacher fingertip, 4 to 6 units of a 512-unit table for the PushT pusher and block, and 6 to 8 mm for the Cube gripper and cube. It is used for drawing only. The controller never sees it.

**The latent-space view.** Diffusion and control happen in latent space (192 numbers, 384 on the robot arm). The view draws two of those dimensions: the first two principal components of the finished paths of that run, turned so that the current view is on the left and the goal on the right. They hold 25 to 63% of the variance of those paths, so distances in it are only a hint. The denoising is the recorded one, at 16 of 50 steps. In TwoRoom, Reacher, PushT and Cube the planner spaces the finished paths evenly along their length afterwards, which is why the lines shift a little at the end.

**Long horizons break search.** CEM is the cross-entropy method over actions with the same Σ-LeWM. It imagines five world-model steps, 25 frames. The goal lies 100 frames away on TwoRoom and 200 on the others. Start and goal images are pixel-identical for both controllers in every episode shown. We picked episodes that our controller solves. In Reacher 2140, CEM solves the task first, at frame 25 against our 192. The evaluation did not store the action sequences that CEM tried. For the orange futures we ran the same search again on the recorded frames, with the same settings (300 sequences, 30 rounds, 30 kept), and drew 40 of the 300. The motion itself is the recorded one.

**Reach in the X-ray.** The ellipse is a linear estimate from the recorded matrices. Its centre, the cross, is where the actions lead before the controller corrects them; the orange line, Prediction, is the same forecast after the correction. In TwoRoom, PushT and Reacher only the part inside the room, the table or the circle the arm can touch is drawn.

**Cube films.** Rendered again at 720 × 720 from the recorded MuJoCo state. Paths, targets and predictions are drawn on top in the browser, projected with the camera of the simulator.

**Latent distance.** The films stop at our first success, with cube and gripper within 40 mm of the goal: frame 100, 182 and 99 for episodes 7005, 3933 and 1619. CEM did not solve any of the three within 215 frames. Over the whole diagnostic run CEM solves 1 of 50 and our controller 45. Figure 7 in the paper shows medians over all 50 episodes.

**When something moves the object.** Seed 62, object moved at frame 40. Left: ours. Middle: the same controller without surprise detection, which asks for new paths only when progress stalls. Right: the goal. We picked runs that show the effect. These films use an earlier surprise threshold of 5.5; the paper's controller uses 6.5. Some films end before the 400-frame budget. The Cube films are rendered again from the joint states recorded in those runs; the faint white cube and line, added for a moment after the kick, show where the cube came from. The PushT film shows the recorded 224-pixel frames, enlarged.

**DROID.** Isaac Lab simulation. Each side-by-side clip shows one layout for all three methods, at four times real speed. We picked layouts that ours solves: 09 for cube, then banana, and 00 for the others. The table counts all 12 layouts. LeWM, action search is the scene-adapted world model with actions optimised by gradient steps (AdamW), so it is not CEM. The three-panel clips and the films under the drawn plans are new renders of the recorded trials. We set the arm and the objects to the logged poses at every control step and rendered at 1920 × 1080; nothing was simulated again. For π₀.₅ the joint angles were logged. For ours and LeWM only the pose of the gripper was, so we reconstructed joint angles that follow it to within 3 mm. In 105 frames of ours, spread over the five clips, the correlation with the recorded camera picture is at least 0.97, with a median above 0.99.  π₀.₅ ran at 15 Hz and is shown at the 5 Hz of the other two. One film frame is one control step, played at 20 fps, so four times real speed. The wall shows all 60 trials of our controller, misses included, as recorded. 39 of 60 met the goal at least once; checked only at the end it is 38, because marker 03 is lost again.

**Plans on the robot arm.** The benchmark logged which path and target the controller chose, not the 25 paths themselves. We recomputed them: the frozen planner ran again on the recorded camera frames, with the same seeds. In all 75 rounds of the four trials drawn here it chose the same path and the same target as in the log, and no action differs by more than 0.013. Cube to bowl is not drawn: its frames were saved at a lower resolution than the planner saw, and 2 of 14 recomputed rounds picked another path. A small network, used for drawing only, turns latents into positions. Its median error at the fingertips is 8 to 9 mm on held-out demonstrations and 7 to 23 mm on the trials themselves, so a drawn line can sit a little beside the gripper.

## Control Room

- **Latent map.** 9,000 dataset frames for TwoRoom and 10,500 for each other environment, encoded by the frozen world model, in the first six principal components. The share of variance is stated on the page; for Reacher, PushT and Cube it is small, so distances on screen are only a hint there. The captions quote medians over 600 dots: from a dot to its nearest neighbour in the first three components, or six where the text says so, and between random pairs. The unfolded view places each dot by its simulator state.
- **Drive.** The real networks for TwoRoom, PushT and Reacher, exported to ONNX with 8-bit weights, run in a web worker with [ONNX Runtime Web](lab/live/pack/ONNXRUNTIME-LICENSE) 1.31.1, on the CPU. Networks and runtime are packed in `lab/live/pack` as plain scripts, so nothing has to be fetched and the page also works from disk; each environment loads about 56 MB when it is started. The solver is a JavaScript port in `lab/live/controller.js`, with the low-rank precision on PushT. On recorded inputs it chose the same path and target as the Python solver in all 78 cases compared for PushT and Reacher. The environments are in `lab/live/envs.js`. PushT is the original physics engine, compiled to WebAssembly: from a fresh start, 24 episodes of 120 steps stay within 0.000003 pixels of the Python environment and all 312 images compared are identical. Reacher's equations of motion agree with MuJoCo to 4·10⁻⁸ rad over 100 steps. Its image is ray-cast; in latent space it lies 0.7 from the real camera image, against 19 between random poses. The paper uses 25 paths, 100 to 200 waypoints, 50 denoising steps, 3 solver iterations and central differences. The browser uses 8, 48 and 10 (6, 40 and 8 on slower machines), with 2 iterations and forward differences. With 8 paths it reached the goal in 19 of 20 random TwoRoom episodes. On Reacher it reached all 240 goals in 48 simulated visits of five goals each, with shoves, given 600 frames per goal; 235 took at most 300. This is a demonstration and not a benchmark. PushT starts from dataset pairs 100 frames apart, the first 24 drawn at random.
- **PushT in Drive has its own planner.** World model and solver are the paper's; the planner is not. In 92% of the training demonstrations the block ends closer to the middle of the table than it began, and the paper's planners do poorly when a visitor asks for the opposite. We took the paper's recovery planner and trained it for 80,000 more steps on three sources: the original demonstrations, the recovery data, and 52,865 pieces of the training demonstrations moved to a random place on the table, a third of them also rotated, then drawn and encoded again. The planner sees no action labels, as before. Drive also runs PushT differently from the paper. Besides the paper's stall rule, it asks for new paths when no path has moved on for eight control steps, up to 30 times instead of 10. The pusher's target stays on the table, a clicked goal keeps the block's reference point at least 160 pixels from the edge, and an attempt lasts 600 frames, as on Reacher. In all three environments that count starts again after a shove.
- **PushT in Drive, tested.** We simulated 48 visits per test with this page's code at its normal settings, against the paper's standard planner under the paper's stall rule. Both versions got the same starts, shoves, clicks, goal margin and 600 frames. The new planner, the extra rule for new paths and the limit on the pusher are tested together, not one by one. Fresh start: 47 of 48 goals reached against 42. After a shove, in the 46 visits where both versions were shoved before they reached the goal: 43 against 27. Four goals clicked at random, one after the other, each from wherever the last attempt ended: 167 of 192 against 72. Planner and settings were chosen on other shoves and clicks, partly from the same starts.
- **Noise.** The planner's own denoising states and its running guess of the clean paths, recorded at 16 of 50 steps.
- **Reach.** Repeats the budgeted least-squares arithmetic for all 49 candidate targets from recorded matrices. With the paper's settings it picks the recorded target at every moment shown: 13 on TwoRoom, 13 on Reacher, 14 on PushT and 10 on Cube.
- **Solver.** One solve of TwoRoom episode 1979, from recorded tensors. The normal equations and the correction are recomputed from them for a single step with the full budget; the controller takes three steps of a third each. The code is a shortened version of the solver.
- **Forecasts.** Every prediction of a run, compared with the state that followed. The gap contains the readout error above.
- **Flights.** All 60 DROID trials. The line is the point between the fingertips, 148 mm beyond the logged flange position, projected into the film with the camera of the simulator. Colours follow the logged gripper commands. A link such as [marker 03](lab/index.html#flight/marker03) opens one trial.

## Licences

Fonts: [Archivo](assets/fonts/archivo-LICENSE.txt), [STIX Two](assets/fonts/stix-LICENSE.txt) and [JetBrains Mono](assets/fonts/jetbrains-mono-LICENSE.txt), each under the SIL Open Font License. ONNX Runtime Web: [MIT](lab/live/pack/ONNXRUNTIME-LICENSE). The live PushT is built from [`pusht.c`](lab/live/src/pusht.c) and Munk2D ([MIT](lab/live/src/MUNK2D-LICENSE.txt)); its drawing code follows pygame's `draw.c`, so that file is under the [LGPL 2.1](lab/live/src/LGPL.txt). The live Reacher uses the model parameters of dm_control (Apache 2.0).

## Citation

```bibtex
@misc{cornelissen2026decouple,
  title = {Decouple to Plan, Recouple to Control: Long Horizon Goal Reaching using a World Model},
  author = {Ciem Cornelissen and David Vander Mijnsbrugge and Pieter Simoens},
  year = {2026},
  eprint = {2612.37544},
  archivePrefix = {arXiv},
  primaryClass = {cs.RO},
  url = {https://arxiv.org/abs/2612.37544}
}
```
