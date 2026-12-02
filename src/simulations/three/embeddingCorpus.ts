/**
 * A tiny hand-written corpus for the `embedding-space-3d` demo. It was written
 * for this site (no third-party text) to be small enough to read in full and
 * to have three obvious themes, so the resulting word vectors are easy to
 * check by eye. It is illustrative only: real embeddings are trained on
 * billions of words and behave very differently in the details.
 */

export type EmbeddingTheme = 'kitchen' | 'weather' | 'sea';

export const THEME_LABELS: Record<EmbeddingTheme | 'shared', string> = {
  kitchen: 'Kitchen',
  weather: 'Weather',
  sea: 'Sea',
  shared: 'Shared or generic',
};

export const THEME_ORDER: readonly EmbeddingTheme[] = ['kitchen', 'weather', 'sea'];

export const CORPUS: readonly string[] = [
  // Kitchen
  'The baker kneads the dough and puts the bread in the oven.',
  'Mix flour, sugar and butter in a bowl to make the cake dough.',
  'Melt the butter in a pan on the stove.',
  'Chop the onion and garlic with a sharp knife.',
  'Stir the soup with a wooden spoon and taste it.',
  'Add salt and pepper to the soup before you serve it.',
  'The recipe says to bake the cake in a hot oven.',
  'Beat the eggs with milk and sugar.',
  'The bread needs flour, water, salt and yeast.',
  'Fry the onion in butter until the kitchen smells sweet.',
  'Boil the pasta in salted water on the stove.',
  'The cook tastes the sauce and adds more garlic.',
  'A good knife makes it easy to chop vegetables.',
  'The oven is hot, so the bread will bake quickly.',
  'She wrote the recipe for the soup on a card in the kitchen.',
  'The cake needs eggs, butter and sugar.',
  'The cook keeps a spoon and a pan near the stove.',
  'Knead the dough until it is smooth, then let the bread rise.',
  'Dinner is soup with fresh bread and butter.',
  'The pan is hot, so add the garlic and the onion.',
  'The cook follows the recipe and the cake comes out of the oven golden.',
  // Weather
  'Dark clouds gather and the rain begins to fall.',
  'The forecast says rain and wind tomorrow morning.',
  'Thunder and lightning wake the town during the storm.',
  'Snow covers the hills on a cold winter morning.',
  'The sun breaks through the clouds after the rain.',
  'Take an umbrella, because the forecast says rain.',
  'A cold wind blows from the north in winter.',
  'The summer sun makes the afternoon warm.',
  'Fog hides the hills in the early morning.',
  'The storm brings heavy rain and strong wind.',
  'Frost on the grass means the night was cold.',
  'The temperature drops when the clouds clear at night.',
  'Lightning flashes across the sky before the thunder.',
  'A warm summer evening ends with a sudden storm.',
  'The sky is grey and the clouds are low.',
  'The forecast for winter is snow and frost.',
  'The wind pushes the clouds across the sky.',
  'After the storm the sky is clear and the sun is warm.',
  'The temperature in summer is warm, even at night.',
  'The umbrella breaks in the strong wind and rain.',
  // Sea
  'The boat leaves the harbour at high tide.',
  'The captain orders the crew to raise the sail.',
  'Waves crash on the shore near the harbour.',
  'The fishermen pull the net full of fish onto the deck.',
  'The ship drops anchor near the island.',
  'Gulls follow the boat as the crew cleans the fish.',
  'The tide goes out and the shore is wide.',
  'The captain checks the anchor and the sail before the voyage.',
  'The crew sleeps on deck under the stars.',
  'A small island lies beyond the harbour.',
  'The ship sails along the shore to the next port.',
  'The waves are high, so the captain keeps the ship in port.',
  'The net is heavy with fish and salt water.',
  'The crew mends the sail on the deck of the ship.',
  'The boat rides the waves toward the island.',
  'Salt spray covers the deck as the boat sails.',
  'At low tide the fishermen walk on the shore.',
  'The port is busy when the fishing boats come back with fish.',
  'The captain steers the ship past the island at dawn.',
  'They lift the anchor and the boat leaves port.',
  // Sentences that bridge two themes
  'The storm keeps the boats in the harbour.',
  'The wind fills the sail and the boat moves fast.',
  'The fishermen watch the forecast before they sail.',
  'The cook buys fresh fish at the port for the soup.',
  'Rain falls on the deck of the ship.',
  'A warm oven feels good on a cold winter morning.',
  'The crew eats bread and soup on the deck.',
  'Sea salt is used in the kitchen.',
];

/** Hand-assigned theme of each content word (used for colour and shape only, never by the algorithm). */
export const THEME_WORDS: Record<EmbeddingTheme, readonly string[]> = {
  kitchen: [
    'baker', 'dough', 'bread', 'oven', 'flour', 'sugar', 'butter', 'cake', 'pan', 'stove', 'onion', 'garlic', 'knife', 'soup',
    'spoon', 'pepper', 'recipe', 'bake', 'eggs', 'milk', 'kitchen', 'cook', 'chop', 'knead', 'water', 'hot', 'fresh', 'sauce',
  ],
  weather: [
    'clouds', 'rain', 'forecast', 'wind', 'morning', 'thunder', 'lightning', 'storm', 'snow', 'hills', 'cold', 'winter', 'sun',
    'umbrella', 'summer', 'warm', 'fog', 'strong', 'frost', 'night', 'temperature', 'sky', 'clear',
  ],
  sea: [
    'boat', 'harbour', 'tide', 'captain', 'crew', 'sail', 'waves', 'shore', 'fishermen', 'net', 'fish', 'deck', 'ship', 'anchor',
    'island', 'port', 'boats', 'sails', 'salt',
  ],
};

/** Function words dropped before counting (closed-class words carry little topical signal). */
export const STOPWORDS: ReadonlySet<string> = new Set(
  (
    'a an the and or but if then so to of in on at by for from with into onto out up down over under near past toward beyond along ' +
    'across through during before after until when as is are was were be been it its they them their she he you we i this that these ' +
    'there here more most very even back next let says make makes needs keeps comes means goes lies will can good easy'
  ).split(' '),
);
