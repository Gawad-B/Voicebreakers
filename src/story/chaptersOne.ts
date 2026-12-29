/** Chapters one to five. */
import type { Chapter } from './types';

export const NO_SUCH_ADDRESS: Chapter = {
  title: 'No Such Address',
  fighter: 'tavi',
  place: 'station',
  voices: 9,
  memories: [
    'The short way over the fish market roofs',
    'Racing Wen to the corner and letting him win',
    'The whistle that meant: I am nearly home',
    'What Wen was wearing that day',
  ],
  scenes: [
    { right: null, lines: [
      { who: null, text: 'Lowbell. The clock says midnight. It has said midnight for eleven years.', shot: 'place', fog: 0.2 },
      { who: 'tavi', text: 'One letter left. Then I can sit down.', shot: 'left' },
      { who: 'tavi', text: 'The name is washed out. The street is washed out. Great.' },
      { who: null, text: 'Every night Tavi ends the round here. The train on the last platform has never left.', shot: 'behind' },
      { who: 'tavi', text: 'Wen? It is me. I am here now.', burned: [2, 'Hello? It is me. There was a whistle for this. How did it go?'] },
      { who: null, text: 'Nobody answers. Then somebody steps out of the fog, and has no face.', shot: 'place', fog: 0.5 },
    ] },
    { right: 'tamsin', lines: [
      { who: 'tamsin', text: 'You are shaking. Have you eaten today?', shot: 'both', fog: 0.3 },
      { who: 'tavi', text: 'It moved like Juno. It hit like Juno. But there was nobody in there.' },
      { who: 'tamsin', text: 'The fog wears whoever it heard last. Do not shout unless you must. Every true shout costs you something.', shot: 'right' },
      { who: 'tavi', text: 'Costs what?', shot: 'left' },
      { who: 'tamsin', text: 'If I knew that, I would still have it.', shot: 'right' },
    ] },
    { right: 'tavi', grey: true, lines: [
      { who: null, text: 'The train door is open. It has never been open before.', shot: 'place', fog: 0.6 },
      { who: 'tavi', text: 'Wen went to the station to wait for me. I was late. That is all. I was just late.', shot: 'left', burned: [1, 'Somebody went to the station to wait for me. I was late. I am always late.'] },
      { who: null, text: 'Someone sits by the window. They get up. They wear a courier\'s bag.', shot: 'both' },
      { who: 'echo', text: 'You are late.', shot: 'right' },
      { who: 'tavi', text: 'That is my face. Why does it have my face?', shot: 'left' },
    ] },
    { right: 'tavi', grey: true, lines: [
      { who: null, text: 'The grey one falls, and comes apart like wet paper.', shot: 'both', right: 'kneel', fog: 0.5 },
      { who: 'echo', text: 'He waited until the last train. Then he got on, so that he could look for you.', shot: 'right' },
      { who: 'tavi', text: 'There was a red scarf on the seat. I knew it was his. I knew it.', shot: 'left', right: 'gone', burned: [3, 'There was a scarf on the seat. I think it was a child\'s. I do not know why I am crying.'] },
      { who: null, text: 'On the tower is carved: when one voice is left, it may call one name, and the fog will give that person back.', shot: 'place' },
      { who: 'tavi', text: 'One voice left. Then I only have to be faster than eight people.', shot: 'left' },
      { who: null, text: 'Tavi puts the letter back into the bag, and runs.', fog: 0.3 },
    ] },
  ],
  fights: [
    { foe: 'juno', grey: true, called: 'Somebody grey', level: 'easy' },
    { foe: 'nell', grey: true, called: 'Somebody grey', level: 'easy' },
    { foe: 'tavi', grey: true, called: 'Somebody with your face', level: 'normal' },
  ],
};

export const THE_SECOND_KITE: Chapter = {
  title: 'The Second Kite',
  fighter: 'quill',
  place: 'tower',
  voices: 9,
  memories: [
    'The smell of glue and new paper',
    'The first dance, when they both fell over',
    'Sanna counting: one, two, and up',
    'Sanna\'s laugh',
  ],
  scenes: [
    { right: null, lines: [
      { who: null, text: 'Quill flies two kites. She has only ever needed one.', shot: 'behind', fog: 0.2 },
      { who: 'quill', text: 'One, two, and up. Like we said.', shot: 'left', burned: [2, 'There is a way to count before the jump. I had it yesterday.'] },
      { who: null, text: 'The second wire goes tight. Somebody out there is holding the other end.', shot: 'place', fog: 0.5 },
      { who: 'quill', text: 'Sanna. Pull twice if it is you.', shot: 'left' },
      { who: null, text: 'It pulls once. Then it begins to climb the wire.', shot: 'behind' },
    ] },
    { right: 'tamsin', lines: [
      { who: 'tamsin', text: 'I mended your spool. And I brought soup, because I know you.', shot: 'both', fog: 0.3 },
      { who: 'quill', text: 'Do you ever get lonely up here, with all these clocks that stand still?', shot: 'left' },
      { who: 'tamsin', text: 'I have always lived alone. It is quiet. I do not know why I keep two chairs.', shot: 'right' },
      { who: 'tamsin', text: 'Come. One round, so that your hands get warm. I will not go easy on you.' },
    ] },
    { right: 'tavi', lines: [
      { who: 'tavi', text: 'There you are. I ran up all the stairs. Four hundred and six.', shot: 'both', fog: 0.4 },
      { who: 'quill', text: 'You are here for my voice.', shot: 'left' },
      { who: 'tavi', text: 'I have a little brother. He is on a train. He has been so good about waiting.', shot: 'right' },
      { who: 'quill', text: 'I have a partner. She still holds the other wire.', shot: 'left' },
      { who: 'tavi', text: 'Then we are both late. I am sorry, Quill. I am really fast.', shot: 'right' },
    ] },
    { right: 'tavi', lines: [
      { who: null, text: 'Tavi is on their knees. The fog has reached the edge of the roof.', shot: 'both', right: 'kneel', fog: 0.7 },
      { who: 'tavi', text: 'Here. I could not deliver this one. You take it.', shot: 'right' },
      { who: 'tavi', text: 'You will tell them, right? That I was fast?' },
      { who: 'quill', text: 'I will tell everyone.', shot: 'left' },
      { who: null, text: 'The fog passes over the roof.', shot: 'place', right: 'gone', fog: 1 },
      { who: null, text: 'Quill is alone, and holds a letter.', shot: 'left', fog: 0.3 },
      { who: 'quill', text: '...Tell everyone what?' },
    ] },
  ],
  fights: [
    { foe: 'ibo', grey: true, called: 'Somebody grey', level: 'easy' },
    { foe: 'tamsin', grey: false, called: 'Tamsin, a friend', level: 'easy' },
    { foe: 'tavi', grey: false, called: 'Tavi, who is late', level: 'normal' },
  ],
};

export const FIVE_NAMES: Chapter = {
  title: 'Five Names',
  fighter: 'juno',
  place: 'station',
  voices: 8,
  memories: [
    'Tea from the boiler, far too strong',
    'The song the shift sang off key',
    'Who always lost at cards',
    'The sixth name',
  ],
  scenes: [
    { right: null, lines: [
      { who: 'juno', text: 'Bram. Odile. Little Per. Hana. Goss.', shot: 'left', fog: 0.2 },
      { who: 'juno', text: 'Bram, Odile, Little Per, Hana, Goss. And.' },
      { who: null, text: 'Six cups hang over the boiler. Juno says the names every morning before she lights the fire.', shot: 'place' },
      { who: 'juno', text: 'And. Come on. Six cups. And.', shot: 'left', burned: [3, 'Five names. There are six cups. Who hangs up a cup too many?'] },
      { who: null, text: 'Something runs along the platform. It is very fast. It has been running for a long time.', shot: 'behind', fog: 0.5 },
    ] },
    { right: 'tamsin', lines: [
      { who: 'juno', text: 'It had a bag. Who fights with a bag? I nearly laughed.', shot: 'both', fog: 0.3 },
      { who: 'tamsin', text: 'There have always been eight of us, and none of us carries a bag.', shot: 'right' },
      { who: 'juno', text: 'Then why did I say sorry to it?', shot: 'left' },
      { who: 'tamsin', text: 'Your glove leaks. Hold still. Have you eaten?', shot: 'right' },
      { who: null, text: 'On the wall hang nine frames. In one of them there is no picture.', shot: 'place', fog: 0.5 },
    ] },
    { right: 'quill', lines: [
      { who: 'quill', text: 'I have to give you a letter. I do not know who gave it to me.', shot: 'both', fog: 0.4 },
      { who: 'juno', text: 'You did not climb down from your roof for a letter.', shot: 'left' },
      { who: 'quill', text: 'No. When only one is left, she comes back. She used to laugh so loud.', shot: 'right' },
      { who: 'juno', text: 'I have six people in that fog, and I can call one. Do you know what that is like? Choosing?', shot: 'left' },
      { who: 'quill', text: 'I would give anything to have that problem.', shot: 'right' },
    ] },
    { right: 'quill', lines: [
      { who: null, text: 'One kite lies on the rails. The other is still in the air, and nobody holds it.', shot: 'both', right: 'kneel', fog: 0.7 },
      { who: 'quill', text: 'Oh. It is pulling. Twice. Juno, it is pulling twice.', shot: 'right' },
      { who: 'juno', text: 'Then go. Go and dance.', shot: 'left' },
      { who: null, text: 'The wire runs out into the fog, and then it is gone.', shot: 'place', right: 'gone', fog: 1 },
      { who: 'juno', text: 'Bram. Odile. Little Per. Hana.', shot: 'left', fog: 0.3 },
      { who: 'juno', text: 'Bram. Odile. Hana. That is everyone. That is the whole shift.', burned: [2, 'Bram. Odile. There were two of us on nights. It was always hard with two.'] },
    ] },
  ],
  fights: [
    { foe: 'tavi', grey: true, called: 'Somebody fast', level: 'normal' },
    { foe: 'marlo', grey: true, called: 'Somebody grey', level: 'normal' },
    { foe: 'quill', grey: false, called: 'Quill, who holds a wire', level: 'normal' },
  ],
};

export const BLANK_TAGS: Chapter = {
  title: 'Blank Tags',
  fighter: 'ibo',
  place: 'grove',
  voices: 7,
  memories: [
    'Which tree gave the sweet pears',
    'Pim asleep in the apple basket',
    'The bedtime story with the brave worm',
    'The colour of Pim\'s eyes',
  ],
  scenes: [
    { right: null, lines: [
      { who: null, text: 'Ibo writes a name on a tag and ties it to the tree. He does this for everyone the fog takes.', shot: 'behind', fog: 0.2 },
      { who: null, text: 'In the morning the tags are blank. Then he starts again.', shot: 'place' },
      { who: 'ibo', text: 'Good morning, all. I have forgotten you again. Forgive an old man.', shot: 'left' },
      { who: 'ibo', text: 'But not you, Pim. Green eyes, like the leaves used to be.', burned: [3, 'But not you, Pim. Your eyes were. They were open. They looked at me.'] },
      { who: null, text: 'Two of the tags move, although there is no wind. Somebody dances under them.', shot: 'place', fog: 0.5 },
    ] },
    { right: 'nell', lines: [
      { who: 'nell', text: 'You tie up names. I cut out people. May I have one of your names? I have so many who need one.', shot: 'both', fog: 0.3 },
      { who: 'ibo', text: 'They are blank, child.', shot: 'left' },
      { who: 'nell', text: 'So are mine. Perhaps they fit.', shot: 'right' },
      { who: 'ibo', text: 'These belong to someone. Hands off the tree.', shot: 'left' },
      { who: 'nell', text: 'Everyone says that. "They belong to someone." And then they cannot tell me who.', shot: 'right' },
    ] },
    { right: 'juno', lines: [
      { who: 'juno', text: 'Ibo. Tie one on for me, will you? In case.', shot: 'both', fog: 0.4 },
      { who: 'ibo', text: 'Do not do this, Juno. You brought coal to my house every winter.', shot: 'left' },
      { who: 'juno', text: 'I have one name left. One. If I wait until tomorrow I will not know what I am fighting for.', shot: 'right' },
      { who: 'ibo', text: 'I have only ever had one.', shot: 'left' },
      { who: 'juno', text: 'Then you know. Put your hands up, old man.', shot: 'right' },
    ] },
    { right: 'juno', lines: [
      { who: null, text: 'The steam goes out of Juno\'s gloves. For the first time in years her hands are still.', shot: 'both', right: 'kneel', fog: 0.7 },
      { who: 'juno', text: 'There was a letter. In my coat. It is not mine. Nothing in there is mine.', shot: 'right' },
      { who: 'juno', text: 'Ibo? Say them for me. Every morning. Bram, and.' },
      { who: 'ibo', text: 'And who? Juno. And who?', shot: 'left' },
      { who: null, text: 'The fog goes through the orchard, and takes its time.', shot: 'place', right: 'gone', fog: 1 },
      { who: null, text: 'Ibo stands under the tree with a pen and a tag. He stands there until it gets dark.', shot: 'behind', fog: 0.3 },
      { who: 'ibo', text: 'I was going to write something.', shot: 'left' },
    ] },
  ],
  fights: [
    { foe: 'quill', grey: true, called: 'Somebody who dances', level: 'normal' },
    { foe: 'nell', grey: false, called: 'Nell, who wants a name', level: 'normal' },
    { foe: 'juno', grey: false, called: 'Juno, who has one name left', level: 'normal' },
  ],
};

export const THE_DARK_LAMP: Chapter = {
  title: 'The Dark Lamp',
  fighter: 'marlo',
  place: 'harbour',
  voices: 6,
  memories: [
    'How to read tomorrow\'s weather in the gulls',
    'Edric cheating at draughts',
    'The knot Edric taught him',
    'Edric\'s voice on the water, calling his name',
  ],
  scenes: [
    { right: null, lines: [
      { who: null, text: 'The lamp has been dark since that night. Marlo still cleans the glass.', shot: 'place', fog: 0.3 },
      { who: 'marlo', text: 'The sea was high, so I shouted for more light. And I got it. The brightest light there ever was.', shot: 'left' },
      { who: 'marlo', text: 'They called up from the ship: Marlo, where are the rocks?' },
      { who: 'marlo', text: 'And I did not know. I had known it all my life, and I did not know.' },
      { who: null, text: 'There are steps on the pier. Slow and heavy, with a hiss of steam.', shot: 'behind', fog: 0.5 },
    ] },
    { right: null, lines: [
      { who: 'marlo', text: 'It kept its fists up to the end. Whoever that was, they worked hard for a living.', shot: 'left', fog: 0.4 },
      { who: null, text: 'From the wreck somebody knocks. Three times, then a pause. Three times, then a pause.', shot: 'place' },
      { who: 'marlo', text: 'That is Edric\'s knock. He never could wait for a door.', shot: 'left', burned: [3, 'That is someone\'s knock. I ought to open. I ought to know who it is.'] },
      { who: null, text: 'Marlo opens the hatch. Something runs out past him, very fast.', shot: 'behind', fog: 0.6 },
    ] },
    { right: 'ibo', lines: [
      { who: 'ibo', text: 'I came down to ask whether you can write. My tags stay empty.', shot: 'both', fog: 0.4 },
      { who: 'marlo', text: 'You came down with a shovel, Ibo.', shot: 'left' },
      { who: 'ibo', text: 'She is seven years old, and she is out there without a coat.', shot: 'right' },
      { who: 'marlo', text: 'I have thirty-one men out there, and I put them there.', shot: 'left' },
      { who: 'ibo', text: 'Then you will understand that I cannot stop.', shot: 'right' },
    ] },
    { right: 'ibo', lines: [
      { who: null, text: 'Ibo sits down on the wet stones as if he were very tired.', shot: 'both', right: 'kneel', fog: 0.7 },
      { who: 'ibo', text: 'I have written one for me. Tie it on somewhere, will you? Somewhere with wind.', shot: 'right' },
      { who: 'marlo', text: 'I will. I promise.', shot: 'left' },
      { who: null, text: 'The fog comes over the water, straight for the light that is not there.', shot: 'place', right: 'gone', fog: 1 },
      { who: null, text: 'In Marlo\'s hand lie a letter and a tag. Both are blank.', shot: 'left', fog: 0.3 },
      { who: 'marlo', text: 'Rubbish. The tide brings in all sorts of things.' },
      { who: null, text: 'He ties the tag to the railing all the same. He uses a good knot.', shot: 'behind', burned: [2, 'He tries to tie the tag to the railing. The knot will not hold.'] },
    ] },
  ],
  fights: [
    { foe: 'juno', grey: true, called: 'Somebody with heavy hands', level: 'normal' },
    { foe: 'tavi', grey: true, called: 'Somebody fast', level: 'normal' },
    { foe: 'ibo', grey: false, called: 'Ibo, with a shovel', level: 'normal' },
  ],
};
