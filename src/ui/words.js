// What is written under the photos: [one sun, two suns, three suns].
export const NAMES = { giraffe: 'Giraffe', hippo: 'Hippo', meerkats: 'Meerkats', elephant: 'Elephant', flamingo: 'Flamingo', lion: 'Lion' };
export const CAPTIONS = {
  giraffe: ['Giraffe, being tall', 'Giraffe, about to do something', 'Giraffe, cleaning its own nose'],
  hippo: ['Hippo, pretending to be a rock', 'Hippo, opening for business', 'Hippo, with a lodger'],
  meerkats: ['Meerkats, waiting', 'Meerkats, up to something', 'Meerkats, photographing you'],
  elephant: ['Elephant, thinking', 'Elephant, loading water', 'Elephant, launching a duck'],
  flamingo: ['Flamingo, standing', 'Flamingo, leaning too far', 'Flamingo, the other way up'],
  lion: ['Lion, before the wind', 'Lion, feeling a breeze', 'Lion, in a shampoo advert'],
};
export const MISSED = (animal) => `${NAMES[animal]}, missed. It was there, honestly`;
export const BUSH = ['A very good bush', 'Nobody there. Lovely grass, though', 'You photographed the wind', 'Modern art'];
export const owlCaption = (owl) => {
  const s = (owl.heldMs / 1000).toFixed(1);
  return { 'owl-wins': `The owl wins after ${s} seconds`, 'you-win': 'You out-stared an owl', 'no-camera': 'The owl is not fooled by a space bar' }[owl.result] ?? 'The owl';
};
