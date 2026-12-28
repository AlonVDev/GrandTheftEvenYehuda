// Every text a player sees, in Hebrew and English.
export type Lang = 'he' | 'en';

const he = {
  title: 'גרנד ת׳פט אבן יהודה',
  subtitle: 'משחק חינמי ברחובות האמיתיים של אבן יהודה',
  play: 'שחק',
  loading: 'טוענים את העיירה…',
  language: 'English',
  credits: 'קרדיטים',
  close: 'סגירה',
  help_keyboard: 'WASD הליכה · Shift ריצה · רווח קפיצה · עכבר מבט · F כניסה לרכב · M מפה',
  help_touch: 'צד ימין: הליכה (עד הסוף: ריצה) · צד שמאל: מבט',
  help_gamepad: 'סטיק שמאלי הליכה · סטיק ימני מבט · RT ריצה · Y כניסה לרכב',
  drive_keyboard: 'W גז · S בלם ורוורס · A/D היגוי · רווח בלם יד · C מבט מבפנים · F יציאה · M מפה',
  drive_touch: 'צד ימין: היגוי וגז · צד שמאל: מבט',
  drive_gamepad: 'RT גז · LT בלם · לחיצה על הסטיק הימני: מבט מבפנים · Y יציאה',
  enter: 'היכנס לרכב',
  leave: 'צא מהרכב',
  jump: 'קפיצה',
  handbrake: 'בלם יד',
  seat: 'החלף מבט',
  map: 'מפה',
  map_me: 'איפה אני',
  map_all: 'כל העיירה',
  zoom_in: 'להתקרב',
  zoom_out: 'להתרחק',
  km: 'ק"מ',
  metres: 'מ׳',
  map_3d: 'מפה בתלת־ממד',
  mini_3d: 'מפה קטנה בתלת־ממד',
  debug: 'מצב בדיקה',
  pin_how: 'לחצו על המפה כדי לבחור מקום',
  go: 'שיגור לכאן',
  travelling: 'טוענים את המקום…',
  fly: 'תעופה',
  land: 'נחיתה',
  up: 'למעלה',
  down: 'למטה',
  fly_keyboard: 'WASD תעופה · Shift מהר · רווח למעלה · C למטה · V נחיתה',
  fly_touch: 'צד ימין: תעופה (עד הסוף: מהר) · צד שמאל: מבט',
  fly_gamepad: 'סטיק שמאלי תעופה · RT מהר · A למעלה · B למטה · חץ למעלה: נחיתה',
  debug_keyboard: 'מצב בדיקה: V תעופה · M מפה ושיגור',
  debug_touch: 'מצב בדיקה: תעופה בכפתור, שיגור מהמפה',
  debug_gamepad: 'מצב בדיקה: חץ למעלה תעופה · Back מפה ושיגור',
  edge: 'כאן נגמרת אבן יהודה',
  speed: 'קמ"ש',
  fps_now: 'תמונות בשנייה',
  fps_mean: 'ממוצע',
  fps_low: 'הנמוך (1%)',
  failed: 'הטעינה נכשלה. רעננו את הדף.',
  no_webgl: 'הדפדפן הזה לא מצליח להציג גרפיקה תלת-ממדית.',
  fiction: 'זה משחק. שום אדם או עסק אמיתי אינו מטרה לפשע או לקרב.',
  credits_by: 'משחק של אלון ועמית.',
};

const en: Record<keyof typeof he, string> = {
  title: 'Grand Theft Even Yehuda',
  subtitle: 'A free game in the real streets of Even Yehuda',
  play: 'Play',
  loading: 'Loading the town…',
  language: 'עברית',
  credits: 'Credits',
  close: 'Close',
  help_keyboard: 'WASD walk · Shift run · Space jump · Mouse look · F get in the car · M map',
  help_touch: 'Left side: walk (all the way: run) · Right side: look',
  help_gamepad: 'Left stick walk · Right stick look · RT run · Y get in the car',
  drive_keyboard: 'W gas · S brake and reverse · A/D steer · Space handbrake · C driver’s view · F get out · M map',
  drive_touch: 'Left side: steer and gas · Right side: look',
  drive_gamepad: 'RT gas · LT brake · Press right stick: driver’s view · Y get out',
  enter: 'Get in the car',
  leave: 'Get out',
  jump: 'Jump',
  handbrake: 'Handbrake',
  seat: 'Change view',
  map: 'Map',
  map_me: 'Where am I',
  map_all: 'Whole town',
  zoom_in: 'Zoom in',
  zoom_out: 'Zoom out',
  km: 'km',
  metres: 'm',
  map_3d: '3D map',
  mini_3d: '3D mini-map',
  debug: 'Debug mode',
  pin_how: 'Tap the map to choose a place',
  go: 'Teleport here',
  travelling: 'Loading the place…',
  fly: 'Fly',
  land: 'Land',
  up: 'Up',
  down: 'Down',
  fly_keyboard: 'WASD fly · Shift fast · Space up · C down · V land',
  fly_touch: 'Left side: fly (all the way: fast) · Right side: look',
  fly_gamepad: 'Left stick fly · RT fast · A up · B down · D-pad up: land',
  debug_keyboard: 'Debug mode: V fly · M map and teleport',
  debug_touch: 'Debug mode: fly with the button, teleport from the map',
  debug_gamepad: 'Debug mode: D-pad up fly · Back map and teleport',
  edge: 'Even Yehuda ends here',
  speed: 'km/h',
  fps_now: 'Frames per second',
  fps_mean: 'Average',
  fps_low: 'Lowest 1%',
  failed: 'Loading failed. Please refresh the page.',
  no_webgl: 'This browser cannot show 3D graphics.',
  fiction: 'This is a game. No real person or business is a target of any crime or fight in it.',
  credits_by: 'A game by Alon and Amit.',
};

/** For errors before the texts are ready. */
export const START_FAILED = `${he.failed} / ${en.failed}`;

export type TextKey = keyof typeof he;
const ALL: Record<Lang, Record<TextKey, string>> = { he, en };
const KEY = 'gtey-lang';

/** Licences ask for these lines in their own wording, so they are the same in both languages. */
export const CREDITS = [
  'Map data © OpenStreetMap contributors (ODbL). The map tiles of this game are a derived database under the ODbL.',
  'Buildings: Overture Maps Foundation. Positions checked against GovMap, © Survey of Israel.',
  'Cars based on models from the CARLA simulator, CC BY 4.0, modified.',
  'Racing and classic cars from VDrift (GPL-2.0) and Speed Dreams (Free Art License 1.3), modified. Authors: cars/CREDITS.txt.',
  'Textures and plant scans: Poly Haven (CC0). People: MakeHuman community (CC0). Motion: CMU Graphics Lab Motion Capture Database.',
  'Head shape: ICT-FaceKit, MIT License, © 2020 USC Institute for Creative Technologies. Skin detail: “Infinite, 3D Head Scan” by Lee Perry-Smith, www.triplegangers.com, CC BY 3.0, modified.',
  'Buildings, street objects and materials: White City by Amit. Map corrections: Grand Even Yehuda by Alon.',
  'three.js (MIT), Rapier (Apache-2.0).',
];

export class Text {
  lang: Lang;
  onChange: () => void = () => {};
  constructor() {
    const ask = new URLSearchParams(location.search).get('lang') ?? localStorage.getItem(KEY);
    this.lang = ask === 'en' ? 'en' : 'he';
    this.apply();
  }
  get(k: TextKey) { return ALL[this.lang][k]; }
  toggle() { this.lang = this.lang === 'he' ? 'en' : 'he'; localStorage.setItem(KEY, this.lang); this.apply(); this.onChange(); }
  private apply() {
    document.documentElement.lang = this.lang;
    document.documentElement.dir = this.lang === 'he' ? 'rtl' : 'ltr';
    document.title = this.get('title');
    for (const e of document.querySelectorAll<HTMLElement>('[data-text]')) e.textContent = this.get(e.dataset.text as TextKey);
    for (const e of document.querySelectorAll<HTMLElement>('[data-label]')) e.ariaLabel = this.get(e.dataset.label as TextKey);
  }
}
