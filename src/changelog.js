// Release history, newest first. This is the single source of truth for the
// version the app reports, so add a new entry at the top whenever an update is
// pushed and keep the version in package.json matching the top entry.
//
// Keep notes written for the person using Showround rather than for us: what
// they can now do, not which files changed.

export const releases = [
  {
    version: '0.21.0',
    date: '2027-01-01',
    title: 'An account button',
    notes: [
      'The person icon at the top right signs you in and out without opening Publish.',
      'Signed in, it shows your plan, how many hosted tours you have used, and when your trial ends or your next payment is due.',
      'From there you can choose a plan, or open your billing page to change plan, update your card, download invoices or cancel.',
    ],
  },
  {
    version: '0.20.0',
    date: '2027-01-01',
    title: 'Branding now follows your hosting plan',
    notes: [
      'The "Hide Showround branding" switch has gone from Settings, Compress and export, and Publish.',
      'Tours you export to host yourself carry the Showround logo.',
      'For hosted tours, the Studio and Agency plans swap the logo for one small credit line automatically.',
      'Publish now shows your plan, and how many tours you have used.',
    ],
  },
  {
    version: '0.19.0',
    date: '2027-01-01',
    title: 'A clearer warning before importing over a tour',
    notes: [
      'Importing over a tour you have open now says plainly if that tour has not been backed up, and offers to back it up first.',
      'If you have backed it up and not changed it since, it tells you so.',
      'Publish has moved to the end of the top bar and is easier to spot.',
    ],
  },
  {
    version: '0.18.0',
    date: '2027-01-01',
    title: 'Sign in to publish',
    notes: [
      'Publishing a hosted tour now uses an account. Enter your email address in Publish and open the link you are sent. There is no password.',
      'You see and manage only your own published tours.',
      'Your plan sets how many tours you can host and how many scenes each can have. Publish shows where you stand.',
      'Everything else, including exporting a tour to host yourself, works without an account as before.',
    ],
  },
  {
    version: '0.17.0',
    date: '2027-01-01',
    title: '360° photos only for now',
    notes: [
      'New scenes are 360° photos. Adding video is switched off for the time being, and will come back later.',
      'If you choose or drop a video, Showround tells you and adds any photos you chose with it.',
      'Tours you have already made are not affected. A tour with video scenes still opens, plays, exports and imports as before.',
    ],
  },
  {
    version: '0.16.0',
    date: '2027-01-01',
    title: 'More icons for pins',
    notes: [
      'Arrows now come in all four directions: up, down, left and right.',
      'New icons for a reception or office desk, a classroom board, a school cap and children\'s building blocks.',
      'Search the icon picker for "arrow", "office", "reception", "classroom", "school" or "nursery" to find them.',
    ],
  },
  {
    version: '0.15.0',
    date: '2027-01-01',
    title: 'Limit how far visitors can turn',
    notes: [
      'Each scene has a new Look around setting in the panel on the right: Full circle, Half or Fixed. Use Half to keep something out of sight, such as scaffolding behind the camera.',
      'Turn the scene to face the middle of what you want shown, then choose Half or Fixed. Visitors never see past the edge of that half, on any screen.',
      'While you edit you can still turn all the way round to place pins. The limit applies in Preview and in tours you export, and Showround tells you if a pin ends up where visitors cannot reach it.',
      'Scenes you have not changed still turn all the way round, and tours you have already made open exactly as before.',
      'The switch that hides a scene from the scene menu is now in the same panel, as well as on the eye button in the Scenes list.',
      'Exported files are now named for what they are: a compressed export ends in -tour and a backup ends in -backup.',
    ],
  },
  {
    version: '0.14.0',
    date: '2027-01-01',
    title: 'Choose which scenes are on the menu',
    notes: [
      'Each scene in the Scenes list has an eye button that hides it from the scene menu on the published tour. Use it for corridors and landings, so the menu lists only the main rooms.',
      'A hidden scene is still part of the tour. Visitors pass through it by following hotspots, and the menu shows its name while they are there.',
      'Showround warns you if you hide a scene that no hotspot leads to, since visitors could not reach it.',
      'The buttons on each row now sit over the end of the name when you point at it, which leaves more room for long scene names.',
    ],
  },
  {
    version: '0.13.0',
    date: '2027-01-01',
    title: 'Full screen for embedded tours',
    notes: [
      'Embedded tours now have a full screen button beside the scene menu. Select it again, or press Esc, to go back to the page.',
      'On an iPhone, where web pages cannot go full screen, the button opens the tour in a tab of its own so it fills the screen.',
      'The embed code has not changed. Export a tour again and upload it to add the button to a tour that is already on your website.',
    ],
  },
  {
    version: '0.12.0',
    date: '2027-01-01',
    title: 'Hide the Showround branding',
    notes: [
      'A new Hide Showround branding option swaps the Showround logo on exported tours for one small line: 360° Tours by Chaos Created.',
      'Choose it as you export, in the Compress and export box, or in Tour settings. The choice is remembered with the tour and applies to backups too.',
      'Tours you have already published keep the branding they were exported with. Export again to change it.',
    ],
  },
  {
    version: '0.11.0',
    date: '2027-01-01',
    title: 'Reference numbers for client notes',
    notes: [
      'Every scene now has a short reference, such as K47. A client reviewing a tour can quote it in their notes, so you know exactly which scene they mean.',
      'Turn on Show reference numbers in Tour settings to see them in the Scenes list. Tours you export while it is on show the reference in the corner of the picture and in the scene menu.',
      'Turn it off before you export the finished tour. The references themselves are kept either way, in backups and compressed exports alike.',
      'A scene keeps its reference when you rename it, and a deleted scene\'s reference is never given to another.',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-12-21',
    title: 'Smaller tours for your website',
    notes: [
      'Compress and export makes a smaller copy of your tour to put online. Choose Standard or High, and see how much space you save before you export.',
      'Export tour is now called Back up. It exports the tour at full quality, exactly as before, and its file name ends in -backup.',
      'The photos in the editor are never reduced. If you import a compressed tour later, Showround tells you it is the smaller copy.',
      'Videos are included as they are for now. Only photos are made smaller.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-12-21',
    title: 'Your tour saves itself',
    notes: [
      'Showround now saves your tour in your browser as you work. Refresh the page or come back tomorrow and it opens where you left it, photos and videos included.',
      'The tour is kept in the browser you made it in, on that computer. To move it or keep a copy, export it as before.',
      'Delete a scene with the bin button on its row in the Scenes list. Hotspots in other scenes that led to it are removed too.',
      'Start a new tour, in Tour settings, clears everything so you can begin again.',
      'The Cancel and Use the default buttons were blank when choosing a view. They now show their labels.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-10-16',
    title: 'Smoother moves between rooms',
    notes: [
      'Following a hotspot now turns towards it and moves forward, then fades into the next room. Choosing a room from the menu fades between them.',
      'This works in Preview and in published and embedded tours. Export your tour again to add it to a tour you have already published.',
      'If a visitor has reduced motion turned on in their device settings, they see a short fade instead.',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-10-16',
    title: 'Rename your scenes',
    notes: [
      'Rename a scene from the Scenes list with the pencil button, or double-click its name. Press Enter to save or Esc to cancel.',
      'The file name follows, so a scene called Front garden exports as front-garden.jpg. Hotspots that link to the scene keep working.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-10-16',
    title: 'More icons, and pick where people look',
    notes: [
      'Forty icons to choose from, up from twelve, including books, seating, coffee, plants and flowers. A search box helps you find the one you want.',
      'Starting view sets which way visitors face when your tour opens. Turn the scene to the angle you want and save it.',
      'Each hotspot can now choose which way visitors face when they arrive in the next room.',
      'Tours you exported earlier open just as they did before.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-09-14',
    title: 'Choose your pin colours',
    notes: [
      'A new Tour settings button sets the colour of your hotspots and your info points across the whole tour. Pick one of eight presets or type any hex code.',
      'Colours carry through to published and embedded tours. Tours you made earlier keep the colours they already had.',
    ],
  },
  {
    version: '0.4.1',
    date: '2026-09-03',
    title: 'Notes stay in the picture',
    notes: [
      'A note attached near the edge of the picture now opens inwards instead of running off the side. This applies to published tours too.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-09-03',
    title: 'Tidier info points',
    notes: [
      'Long info point titles now wrap neatly inside their box instead of spilling across the picture.',
      'The settings panel only shows the fields that apply, so info points no longer ask you to link a scene.',
      'Info point notes now show how many characters you have left.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-09-03',
    title: 'A front door for Showround',
    notes: [
      'showround.app now has a home page, and the editor has moved to showround.app/app. Worth updating your bookmark.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-09-03',
    title: 'Pick up where you left off',
    notes: [
      'You can now import a tour you exported earlier and carry on editing it, scenes, hotspots, icons and all.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-09-03',
    title: 'Showround is live',
    notes: [
      'Scenes can now be 360° photos as well as video, and a single tour can mix the two freely.',
      'Hotspots and info points take an icon from a set of twelve, chosen when you place one and changeable afterwards.',
      'A new Embed button gives you the code to drop a tour into any web page, with the picture filling the frame.',
    ],
  },
]

export const currentRelease = releases[0]
