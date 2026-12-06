// App settings — edit these, no coding needed.
window.RBTW_CONFIG = {
  // The app name shown in the header. Change when the club decides.
  appName: 'The Spice Hut',
  appByline: 'brought to you by Read Between the Wines Book Club',

  // Affiliate IDs. Leave blank until you're approved; links still work without them.
  googleBooksKey: 'AIzaSyCtm2anXlyIQDXQ5sukliFMSDRHYHw9W9c',   // optional free Google Books API key (see README). Without one, Google's shared limit runs out and the app falls back to Open Library.
  amazonTag: '',        // e.g. 'readbetweenthe-20' from Amazon Associates
  bookshopId: '',       // Bookshop.org affiliate ID (number), e.g. '12345'

  // Google Sheet the club tags books in ("Read Between the Wines - Book Tags").
  // The app reads its Books tab; rows marked Live show up, Draft rows stay hidden.
  // The sheet must be shared as "Anyone with the link: Viewer".
  tagSheetId: '1gBZdKTDEmWk7uPBhevtszVYa-5R3IpuOgRMyVNvlPdo',

  // Supabase project (accounts, community, synced shelves, votes).
  // The publishable key is meant to be public; the database's security rules protect the data.
  supabaseUrl: 'https://fqvetjqdhlrecnqsirxc.supabase.co',
  supabaseKey: 'sb_publishable_eTxO223VhVIuXONfMPiztg_YRR994hr',

  // Minimum age for the age gate (wine + spicy content).
  minAge: 21
};
