/**
 * Public OAuth client IDs for connecting YouTube and Facebook without stream keys. These are not
 * secrets (Google and Meta treat client IDs as public); no client secret ever lives in the app.
 * Both apps are in testing mode: only listed test users can connect until they are verified.
 */
export const GOOGLE = {
  androidClientId: '849339393601-dciithrbjtujbv7c1n7cmpu46ni7u17j.apps.googleusercontent.com',
  webClientId: '849339393601-mn5tnddav0nv87t368vm01tv78i51v76.apps.googleusercontent.com',
  /** Create, start and end live broadcasts on the signed-in channel. */
  scopes: ['https://www.googleapis.com/auth/youtube'],
};

export const META = {
  appId: '1442839851358172',
  /**
   * Facebook Login for Business asks for permissions through a saved configuration. While it is
   * empty, the classic scope list is sent instead.
   */
  configId: '1699376455041152',
  scopes: ['public_profile', 'publish_video', 'pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
  graph: 'https://graph.facebook.com/v22.0',
};

/** Where a person finds their own stream key, for the stream-key route. */
export const KEY_PAGES = {
  youtube: 'https://studio.youtube.com/channel/UC/livestreaming',
  facebook: 'https://www.facebook.com/live/producer',
};
