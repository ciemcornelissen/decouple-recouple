/* DROID trials with the planner's own numbers: run names, what they show, and a line for the X-ray */
window.ARM_RUNS=['droid-sequence','droid-can','droid-marker','droid-banana'];
window.ARM_NAMES={'droid-sequence':'Cube, then banana','droid-can':'Can to bin','droid-marker':'Marker to bin','droid-banana':'Banana to bin'};
window.ARM_TEXT={'droid-sequence':'The planner was trained without actions, yet its paths visit the cube, the bowl, the banana, then the bin.'};
/* side-by-side films: file, title, solved of 12 (ours, pi0.5), frames, step at which each method solves this trial, layout */
window.ARM_FILMS=[["sequence","Cube, then banana",5,1,313,[139,null,null],"layout 09"],["bowl","Cube to bowl",9,12,169,[61,44,null],"layout 00"],["can","Can to bin",9,9,169,[65,47,null],"layout 00"],["marker","Marker to bin",9,2,169,[67,null,null],"layout 00"],["banana","Banana to bin",7,10,169,[78,47,null],"layout 00"]];
