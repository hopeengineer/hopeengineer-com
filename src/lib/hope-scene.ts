// What the page asks the background scene to show, and what the scene reports back.
//
// target (written by the mission section; the scene eases toward it):
//   0     the resting field of a thousand lights
//   1..4  the mission's four chapters: alone, the people who stayed, the tree, the home
//   5     the resting field again, reached after the last chapter, so scrolling on never replays the story backwards
// lit (written by the scene): 0..1, how many of the thousand lights are on in the house, for the chapter 4 counter
//
// Only the mission section writes `target`; when it unmounts it sets it back to 0.
export const hopeScene = { target: 0, lit: 0 };
