// Sample catalog. Tropes, spice (0–5) and warnings are starter tags for the club
// to review — they are not official. Pairings are the club's to change.
window.RBTW_TROPES = [
  'Enemies to lovers', 'Grumpy × sunshine', 'Fake dating', 'Slow burn', 'Forced proximity',
  'Morally grey', 'Only one bed', 'Second chance', 'Rivals to lovers', 'Forbidden love',
  'Brother’s best friend', 'Arranged marriage', 'Small town', 'Workplace', 'Academia',
  'Sports romance', 'Fae', 'Dragons', 'Dark romance', 'Stalker', 'Royalty', 'Single parent', 'Bodyguard'
];

// Words people type → the trope they mean.
window.RBTW_SYNONYMS = {
  'enemies': 'Enemies to lovers', 'hate': 'Enemies to lovers', 'grumpy': 'Grumpy × sunshine',
  'sunshine': 'Grumpy × sunshine', 'fake': 'Fake dating', 'pretend': 'Fake dating',
  'slow': 'Slow burn', 'proximity': 'Forced proximity', 'stuck': 'Forced proximity',
  'villain': 'Morally grey', 'grey': 'Morally grey', 'gray': 'Morally grey', 'bed': 'Only one bed',
  'ex': 'Second chance', 'rivals': 'Rivals to lovers', 'rival': 'Rivals to lovers', 'forbidden': 'Forbidden love',
  'brother': 'Brother’s best friend', 'arranged': 'Arranged marriage', 'marriage': 'Arranged marriage',
  'town': 'Small town', 'office': 'Workplace', 'boss': 'Workplace', 'coworker': 'Workplace', 'coworkers': 'Workplace',
  'college': 'Academia', 'professor': 'Academia', 'hockey': 'Sports romance', 'sports': 'Sports romance',
  'athlete': 'Sports romance', 'fairy': 'Fae', 'faerie': 'Fae', 'fae': 'Fae', 'dragon': 'Dragons', 'dragons': 'Dragons',
  'dark': 'Dark romance', 'stalker': 'Stalker', 'prince': 'Royalty', 'king': 'Royalty', 'queen': 'Royalty', 'crown': 'Royalty',
  'dad': 'Single parent', 'mom': 'Single parent', 'bodyguard': 'Bodyguard', 'guard': 'Bodyguard'
};

window.RBTW_BOOKS = [
  { id: 'acotar', title: 'A Court of Thorns and Roses', author: 'Sarah J. Maas', genre: 'Romantasy', series: 'Book 1',
    tropes: ['Enemies to lovers', 'Fae', 'Morally grey', 'Slow burn'], spice: 3,
    warnings: 'Violence, death, explicit sexual content.',
    wine: { name: 'Pinot Noir', style: 'Light red', why: 'Earthy, seductive and a little wild — like faerie wine.' }, motif: 'rose' },
  { id: 'fourth-wing', title: 'Fourth Wing', author: 'Rebecca Yarros', genre: 'Romantasy', series: 'The Empyrean, Book 1',
    tropes: ['Enemies to lovers', 'Dragons', 'Forced proximity', 'Academia'], spice: 3,
    warnings: 'Violence, death, explicit sexual content.',
    wine: { name: 'Cabernet Sauvignon', style: 'Bold red', why: 'Big, dark and dangerous — it can stand up to a dragon.' }, motif: 'wing' },
  { id: 'cruel-prince', title: 'The Cruel Prince', author: 'Holly Black', genre: 'YA Fantasy', series: 'The Folk of the Air, Book 1',
    tropes: ['Enemies to lovers', 'Fae', 'Royalty', 'Morally grey'], spice: 1,
    warnings: 'Violence, death, bullying.',
    wine: { name: 'Moscato d’Asti', style: 'Sweet sparkling', why: 'Sweet on the surface with a bite underneath — very faerie court.' }, motif: 'crown' },
  { id: 'icebreaker', title: 'Icebreaker', author: 'Hannah Grace', genre: 'Sports romance', series: 'Maple Hills, Book 1',
    tropes: ['Rivals to lovers', 'Sports romance', 'Forced proximity', 'Academia'], spice: 4,
    warnings: 'Explicit sexual content.',
    wine: { name: 'Prosecco', style: 'Sparkling', why: 'Bubbly, cold and celebratory — rink-side energy.' }, motif: 'glass' },
  { id: 'love-hypothesis', title: 'The Love Hypothesis', author: 'Ali Hazelwood', genre: 'Contemporary', series: 'Standalone',
    tropes: ['Fake dating', 'Grumpy × sunshine', 'Academia', 'Workplace'], spice: 3,
    warnings: 'Explicit sexual content, workplace harassment.',
    wine: { name: 'Sauvignon Blanc', style: 'Crisp white', why: 'Bright and zesty with a nerdy edge — lab-coat chic.' }, motif: 'glass' },
  { id: 'twngo', title: 'Things We Never Got Over', author: 'Lucy Score', genre: 'Contemporary', series: 'Knockemout, Book 1',
    tropes: ['Grumpy × sunshine', 'Small town', 'Single parent', 'Forced proximity'], spice: 3,
    warnings: 'Explicit sexual content, violence, kidnapping.',
    wine: { name: 'Oaked Chardonnay', style: 'Rich white', why: 'Buttery and comforting — small-town porch sipping.' }, motif: 'rose' },
  { id: 'twisted-love', title: 'Twisted Love', author: 'Ana Huang', genre: 'Contemporary', series: 'Twisted, Book 1',
    tropes: ['Brother’s best friend', 'Grumpy × sunshine', 'Morally grey', 'Bodyguard'], spice: 4,
    warnings: 'Explicit sexual content, violence, past trauma.',
    wine: { name: 'Malbec', style: 'Bold red', why: 'Dark, brooding and smooth — just like him.' }, motif: 'wing' },
  { id: 'king-of-wrath', title: 'King of Wrath', author: 'Ana Huang', genre: 'Contemporary', series: 'Kings of Sin, Book 1',
    tropes: ['Arranged marriage', 'Grumpy × sunshine', 'Slow burn'], spice: 4,
    warnings: 'Explicit sexual content.',
    wine: { name: 'Champagne', style: 'Sparkling', why: 'Old money in a glass.' }, motif: 'crown' },
  { id: 'haunting-adeline', title: 'Haunting Adeline', author: 'H. D. Carlton', genre: 'Dark romance', series: 'Cat and Mouse, Book 1',
    tropes: ['Dark romance', 'Stalker', 'Morally grey'], spice: 5,
    warnings: 'Read the author’s full content warnings first: stalking, graphic violence, dubious consent and other dark themes.',
    wine: { name: 'Syrah', style: 'Dark red', why: 'Smoky, peppery and not for the faint of heart.' }, motif: 'rose' },
  { id: 'spanish-love', title: 'The Spanish Love Deception', author: 'Elena Armas', genre: 'Contemporary', series: 'Standalone',
    tropes: ['Fake dating', 'Workplace', 'Slow burn', 'Enemies to lovers'], spice: 3,
    warnings: 'Explicit sexual content.',
    wine: { name: 'Rioja (Tempranillo)', style: 'Medium red', why: 'A Spanish wedding deserves a Spanish red.' }, motif: 'glass' },
  { id: 'beach-read', title: 'Beach Read', author: 'Emily Henry', genre: 'Contemporary', series: 'Standalone',
    tropes: ['Rivals to lovers', 'Grumpy × sunshine', 'Small town'], spice: 2,
    warnings: 'Grief, infidelity (parental), sexual content.',
    wine: { name: 'Vinho Verde', style: 'Light white', why: 'Breezy, a little fizzy, made for a lake house.' }, motif: 'glass' },
  { id: 'blood-and-ash', title: 'From Blood and Ash', author: 'Jennifer L. Armentrout', genre: 'Romantasy', series: 'Blood and Ash, Book 1',
    tropes: ['Forbidden love', 'Bodyguard', 'Slow burn', 'Royalty'], spice: 3,
    warnings: 'Violence, death, explicit sexual content.',
    wine: { name: 'Zinfandel', style: 'Jammy red', why: 'Blood-red, ripe and indulgent.' }, motif: 'crown' },
  { id: 'powerless', title: 'Powerless', author: 'Lauren Roberts', genre: 'YA Fantasy', series: 'The Powerless Trilogy, Book 1',
    tropes: ['Enemies to lovers', 'Forbidden love', 'Royalty'], spice: 1,
    warnings: 'Violence, death.',
    wine: { name: 'Rosé', style: 'Dry pink', why: 'Pretty, sharp and deceptively strong.' }, motif: 'crown' },
  { id: 'better-than-movies', title: 'Better Than the Movies', author: 'Lynn Painter', genre: 'YA Romance', series: 'Standalone',
    tropes: ['Enemies to lovers', 'Fake dating', 'Small town'], spice: 0,
    warnings: 'Grief (parent).',
    wine: { name: 'Sparkling rosé', style: 'Sparkling', why: 'A rom-com in a glass.' }, motif: 'glass' }
];

// The club's current pick and Spin the Bottle shortlist (edit freely).
window.RBTW_CLUB = {
  currentPickId: 'acotar',
  meetup: '[DATE] · [LOCATION]',
  shortlist: ['Icebreaker', 'The Love Hypothesis', 'Twisted Love', 'Things We Never Got Over', 'Haunting Adeline', 'Powerless']
};

// Authors readers often enjoy together ("If you like X, try Y"). Groups, not rankings —
// the club can add, move or remove names. An author can be in more than one group.
window.RBTW_READALIKES = [
  { label: 'dark romance', authors: ['Rina Kent', 'H.D. Carlton', 'Penelope Douglas', 'Sophie Lark', 'Monty Jay', 'Navessa Allen', 'Katee Robert', 'Danielle Lori'] },
  { label: 'dark mafia romance', authors: ['Rina Kent', 'Sophie Lark', 'Danielle Lori', 'Neva Altaj', 'Cora Reilly', 'Natasha Knight'] },
  { label: 'bully & college romance', authors: ['Rina Kent', 'L.J. Shen', 'Penelope Douglas', 'Ana Huang', 'Monty Jay'] },
  { label: 'spicy billionaire romance', authors: ['Ana Huang', 'Lauren Asher', 'L.J. Shen', 'Meghan Quinn', 'Rina Kent'] },
  { label: 'romantasy', authors: ['Sarah J. Maas', 'Rebecca Yarros', 'Jennifer L. Armentrout', 'Holly Black', 'Carissa Broadbent', 'Lauren Roberts', 'Scarlett St. Clair', 'Raven Kennedy', 'Kerri Maniscalco', 'Elise Kova'] },
  { label: 'sports romance', authors: ['Hannah Grace', 'Elle Kennedy', 'Liz Tomforde', 'Elsie Silver', 'Bal Khabra', 'Sarah Adams'] },
  { label: 'romantic comedy', authors: ['Emily Henry', 'Ali Hazelwood', 'Tessa Bailey', 'Elena Armas', 'Abby Jimenez', 'Christina Lauren', 'Helen Hoang', 'Lucy Score'] },
  { label: 'small-town romance', authors: ['Elsie Silver', 'Lucy Score', 'Devney Perry', 'Lauren Asher', 'Tessa Bailey'] }
];
