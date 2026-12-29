/** Chapters six to nine. */
import type { Chapter } from './types';

export const WRONG_WORDS: Chapter = {
  title: 'Wrong Words',
  fighter: 'odalys',
  place: 'harbour',
  voices: 5,
  memories: [
    'Which streets give the best coins',
    'Cato stealing the last piece of cake',
    'The last line of Cato\'s song',
    'Cato\'s real voice, before the organ',
  ],
  scenes: [
    { right: null, lines: [
      { who: null, text: 'Odalys does not touch the keys. The organ plays all the same.', shot: 'place', fog: 0.3 },
      { who: 'fog', text: 'Lady of the harbour, hang your lantern low.', shot: 'left' },
      { who: 'odalys', text: 'Lantern high, Cato. It was always high.' },
      { who: 'fog', text: 'Lantern low. So that they do not see us coming.' },
      { who: 'odalys', text: 'That was never in the song.', burned: [2, 'Is that in the song? How does the song end? You would tell me, would you not?'] },
      { who: null, text: 'A man comes out of the water. A small paper tag is tied to his wrist.', shot: 'behind', fog: 0.5 },
    ] },
    { right: 'sable', lines: [
      { who: 'sable', text: 'Do you know me? I ask everyone. It does not take long.', shot: 'both', fog: 0.4 },
      { who: 'odalys', text: 'You are the one with the umbrella. Sable.', shot: 'left' },
      { who: 'sable', text: 'That is what it says in the coat. I found the coat on a hook.', shot: 'right' },
      { who: 'odalys', text: 'And whose coat was it?', shot: 'left' },
      { who: 'sable', text: 'You see. You are asking too. Let us fight. Perhaps my hands remember more than I do.', shot: 'right' },
    ] },
    { right: 'marlo', lines: [
      { who: 'marlo', text: 'Turn that thing off, Odalys. Please. It is singing with my brother\'s voice.', shot: 'both', fog: 0.5 },
      { who: 'odalys', text: 'It is Cato. It has always been Cato.', shot: 'left' },
      { who: 'marlo', text: 'It asked me where the rocks are.', shot: 'right' },
      { who: null, text: 'The organ holds one long note. It sounds like a ship.', shot: 'place' },
      { who: 'odalys', text: 'One of us gets their voice back tonight, Marlo. A real one. I am so tired of the wrong words.', shot: 'left' },
    ] },
    { right: 'marlo', lines: [
      { who: null, text: 'Marlo looks out at the sea, not at the fog.', shot: 'both', right: 'kneel', fog: 0.7 },
      { who: 'marlo', text: 'There. Just left of the pier. That is where the rocks are. I have it again.', shot: 'right' },
      { who: 'marlo', text: 'Somebody has to tell them. Take the letter. And tell them: keep to the right.' },
      { who: 'fog', text: 'Keep to the right, Marlo. We are nearly home.', shot: 'place', right: 'gone', fog: 1 },
      { who: null, text: 'The organ falls silent. Then it starts again, with one more voice in it.', shot: 'left', fog: 0.3 },
      { who: 'odalys', text: 'Low voice. Nice. I do not know that one.', burned: [3, 'Two voices. Which of you is Cato? Say something. Say anything.'] },
    ] },
  ],
  fights: [
    { foe: 'ibo', grey: true, called: 'Somebody with a paper tag', level: 'normal' },
    { foe: 'sable', grey: false, called: 'Sable, who asks everyone', level: 'normal' },
    { foe: 'marlo', grey: false, called: 'Marlo, who hears a ship', level: 'hard' },
  ],
};

export const FULL_HOUSE: Chapter = {
  title: 'Full House',
  fighter: 'nell',
  place: 'playhouse',
  voices: 4,
  memories: [
    'The first pair of scissors',
    'Clapping. A great deal of clapping',
    'Which of them sat in the front row',
    'Why she began to cut them out',
  ],
  scenes: [
    { right: null, lines: [
      { who: 'nell', text: 'Good evening! Sold out again. You are all so good to me.', shot: 'left', fog: 0.3 },
      { who: null, text: 'Four hundred seats. In every one of them sits somebody made of cardboard.', shot: 'place' },
      { who: 'nell', text: 'I know that you were people. I am not mad. I only do not know which.', shot: 'left', burned: [3, 'I made you all. It must have been for a reason. One does not cut out four hundred people for nothing.'] },
      { who: null, text: 'In the fifth row somebody stands up. She did not cut that one out.', shot: 'behind', fog: 0.5 },
    ] },
    { right: 'tamsin', lines: [
      { who: 'tamsin', text: 'I brought you bread. You forget to eat when you are working.', shot: 'both', fog: 0.4 },
      { who: 'nell', text: 'Tamsin, look. I woke up, and I had cut out five new ones. A bag. A kite. Gloves. A hat. A lamp.', shot: 'left' },
      { who: 'tamsin', text: 'They are lovely. Who are they?', shot: 'right' },
      { who: 'nell', text: 'I hoped you would know. You always look so sad when you see them.', shot: 'left' },
      { who: 'tamsin', text: 'Do I?', shot: 'right' },
      { who: null, text: 'Behind her the paper kite moves its strings.', shot: 'place', fog: 0.6 },
    ] },
    { right: 'odalys', lines: [
      { who: 'odalys', text: 'You need music for your show.', shot: 'both', fog: 0.5 },
      { who: 'nell', text: 'Oh yes! What does your organ play?', shot: 'left' },
      { who: 'odalys', text: 'I do not know any more. There are so many of them in there now. They all sing at once.', shot: 'right' },
      { who: 'nell', text: 'And you want only one.', shot: 'left' },
      { who: 'odalys', text: 'I want it to be quiet, and then one. Yes.', shot: 'right' },
      { who: null, text: 'Four hundred cardboard heads have turned to the stage. Nobody saw them do it.', shot: 'place' },
    ] },
    { right: 'odalys', lines: [
      { who: null, text: 'The bellows breathe out, and do not breathe in again.', shot: 'both', right: 'kneel', fog: 0.7 },
      { who: 'odalys', text: 'Listen. There he is. All the right words.', shot: 'right' },
      { who: 'odalys', text: 'There is a letter under the lid. I only kept it dry.' },
      { who: 'fog', text: 'Lady of the harbour, hang your lantern high.', shot: 'place', right: 'gone', fog: 1 },
      { who: null, text: 'The theatre is silent. Nell claps, alone, until her hands hurt.', shot: 'left', fog: 0.3 },
      { who: 'nell', text: 'What a lovely ending. Who played that?' },
      { who: null, text: 'She takes the scissors, and begins to cut.', shot: 'behind' },
    ] },
  ],
  fights: [
    { foe: 'marlo', grey: true, called: 'Somebody with a lamp', level: 'normal' },
    { foe: 'quill', grey: true, called: 'Somebody with two kites', level: 'normal' },
    { foe: 'odalys', grey: false, called: 'Odalys, who wants quiet', level: 'hard' },
  ],
};

export const THE_NAME_IN_THE_COAT: Chapter = {
  title: 'The Name in the Coat',
  fighter: 'sable',
  place: 'grove',
  rain: true,
  voices: 3,
  memories: [
    'The sound of rain on a tin roof',
    'A room with a green door',
    'Somebody saying: come in, you are soaked',
    'The name before this name',
  ],
  scenes: [
    { right: null, lines: [
      { who: null, text: 'It rains only where Sable stands.', shot: 'place', fog: 0.3 },
      { who: 'sable', text: 'Sable Orrin. Sable Orrin. If I say it often enough, it will fit.', shot: 'left' },
      { who: 'sable', text: 'I remember a green door. And somebody who said: come in, you are soaked.', burned: [1, 'Somebody said: come in, you are soaked. But I do not know any more where in was.'] },
      { who: null, text: 'On the tree hang hundreds of blank tags. One of them has writing on it. It says: Orrin.', shot: 'behind', fog: 0.5 },
      { who: 'sable', text: 'So he is dead. The man in the coat. Then who has been wearing it?', shot: 'left' },
    ] },
    { right: null, lines: [
      { who: null, text: 'The grey one had an organ on its back. As it fell, it was singing.', shot: 'place', fog: 0.4 },
      { who: 'sable', text: 'I asked it whether it knew me. It said yes.', shot: 'left' },
      { who: 'fog', text: 'You were one of us. You walked out again. Nobody walks out again.', shot: 'behind', fog: 0.6 },
      { who: 'sable', text: 'I was in the fog?', shot: 'left' },
      { who: 'fog', text: 'You left your name here, so that the door would stay open. Do you want it back?', shot: 'place' },
      { who: null, text: 'Someone in gloves comes to fetch them.', fog: 0.7 },
    ] },
    { right: 'nell', lines: [
      { who: 'nell', text: 'Hold still, please. I would like to cut you out. You have such a good outline.', shot: 'both', fog: 0.5 },
      { who: 'sable', text: 'I am looking for the person I was.', shot: 'left' },
      { who: 'nell', text: 'I have four hundred people looking for that. You could sit with them.', shot: 'right' },
      { who: 'sable', text: 'You want to know who they were. If you win, you may ask for only one.', shot: 'left' },
      { who: 'nell', text: 'Yes. And I shall not know which. Is that not the worst thing you have ever heard?', shot: 'right' },
    ] },
    { right: 'nell', lines: [
      { who: null, text: 'Nell sits in the wet grass and looks at her hands, as if someone had just let go of them.', shot: 'both', right: 'kneel', fog: 0.7 },
      { who: 'nell', text: 'Front row. My mother. My father. I cut them out so that I would not forget. And then I forgot.', shot: 'right' },
      { who: 'nell', text: 'Oh, and this is for someone. It has been in the prop box.' },
      { who: null, text: 'The fog closes like a curtain.', shot: 'place', right: 'gone', fog: 1 },
      { who: 'sable', text: 'Two. There have always been two of us.', shot: 'left', fog: 0.4 },
      { who: null, text: 'Sable turns the letter to the light. Rain runs over the paper. For a moment there is a name on it.', shot: 'behind' },
      { who: 'sable', text: 'It is for Tamsin.', shot: 'left' },
    ] },
  ],
  fights: [
    { foe: 'odalys', grey: true, called: 'Somebody who sings', level: 'normal' },
    { foe: 'juno', grey: true, called: 'Somebody in gloves', level: 'hard' },
    { foe: 'nell', grey: false, called: 'Nell, with her scissors', level: 'hard' },
  ],
};

export const MIDNIGHT: Chapter = {
  title: 'Midnight',
  fighter: 'tamsin',
  place: 'tower',
  voices: 2,
  memories: [
    'How to mend a clock with a hairpin',
    'Eight people she has cooked soup for',
    'Someone humming at the other end of the workbench',
    'Why she climbed the tower',
  ],
  scenes: [
    { right: null, lines: [
      { who: null, text: 'Tamsin has made soup. There is enough for nine. She does not know why she always makes so much.', shot: 'place', fog: 0.5 },
      { who: 'tamsin', text: 'It is so quiet in the city. It has always been so quiet.', shot: 'left', burned: [1, 'It is so quiet in the city. Nobody has ever lived here but me.'] },
      { who: null, text: 'She counts the clocks. She counts the chairs. Two.', shot: 'behind' },
      { who: null, text: 'On the stairs somebody is laughing, someone small, with very big scissors.', shot: 'place', fog: 0.7 },
    ] },
    { right: 'tamsin', grey: true, lines: [
      { who: null, text: 'At the very top, under the still hands of the clock, somebody is waiting. She is eleven years younger.', shot: 'both', fog: 0.7 },
      { who: 'echo', text: 'You may not go up there. I am still busy.', shot: 'right' },
      { who: 'tamsin', text: 'With what?', shot: 'left' },
      { who: 'echo', text: 'With midnight. It must not come. The doctor said: not past midnight.', shot: 'right' },
      { who: 'tamsin', text: 'Who? Who would not live past midnight?', shot: 'left' },
      { who: 'echo', text: 'You see? It works. It does not hurt at all.', shot: 'right' },
    ] },
    { right: 'sable', lines: [
      { who: 'sable', text: 'I have a letter for you. I read it. I am sorry. The rain read it to me.', shot: 'both', fog: 0.6 },
      { who: 'tamsin', text: 'You are soaked. Come in. Have you eaten?', shot: 'right', left: 'stand' },
      { who: 'sable', text: 'That was you. The green door. That was you.', shot: 'right' },
      { who: 'tamsin', text: 'I say that to everyone.', shot: 'left' },
      { who: 'sable', text: 'I know. That is why someone has to stop you, and why I can hardly do it.', shot: 'right' },
    ] },
    { right: 'sable', lines: [
      { who: null, text: 'It has stopped raining.', shot: 'both', right: 'kneel', fog: 0.8 },
      { who: 'sable', text: 'It is all right. I have been in there before. It is only like rain, for a very long time.', shot: 'right' },
      { who: 'sable', text: 'Read it. And then be better than us.' },
      { who: null, text: 'The fog takes them gently, like someone it knows.', shot: 'place', right: 'gone', fog: 1 },
      { who: null, text: 'One voice is left. Tamsin opens the letter. It is in her own handwriting.', shot: 'left' },
      { who: null, text: '"You had a sister. You did this. Do not do it again."', shot: 'left' },
      { who: 'fog', text: 'Tamsin. You may call one name. Whom shall we give back?', shot: 'place' },
    ] },
  ],
  fights: [
    { foe: 'nell', grey: true, called: 'Somebody with scissors', level: 'normal' },
    { foe: 'tamsin', grey: true, called: 'You, eleven years ago', level: 'hard' },
    { foe: 'sable', grey: false, called: 'Sable, who brings a letter', level: 'hard' },
  ],
};
