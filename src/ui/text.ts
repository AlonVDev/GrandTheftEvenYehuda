// Every text a player sees, in Hebrew and English.
export type Lang = 'he' | 'en';

const he = {
  title: 'גרנד ת׳פט אבן יהודה',
  subtitle: 'משחק חינמי ברחובות האמיתיים של אבן יהודה',
  play: 'שחק',
  loading: 'טוענים את הרחוב…',
  language: 'English',
  credits: 'קרדיטים',
  close: 'סגירה',
  help_keyboard: 'WASD הליכה · Shift ריצה · רווח קפיצה · עכבר מבט · F כניסה לרכב',
  help_touch: 'צד ימין: הליכה (עד הסוף: ריצה) · צד שמאל: מבט',
  help_gamepad: 'סטיק שמאלי הליכה · סטיק ימני מבט · RT ריצה · Y כניסה לרכב',
  drive_keyboard: 'W גז · S בלם ורוורס · A/D היגוי · רווח בלם יד · F יציאה',
  drive_touch: 'צד ימין: היגוי וגז · צד שמאל: מבט',
  drive_gamepad: 'RT גז · LT בלם · Y יציאה',
  enter: 'היכנס לרכב',
  leave: 'צא מהרכב',
  jump: 'קפיצה',
  handbrake: 'בלם יד',
  edge: 'כאן נגמר החלק של העיירה שכבר בנוי',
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
  loading: 'Loading the street…',
  language: 'עברית',
  credits: 'Credits',
  close: 'Close',
  help_keyboard: 'WASD walk · Shift run · Space jump · Mouse look · F get in the car',
  help_touch: 'Left side: walk (all the way: run) · Right side: look',
  help_gamepad: 'Left stick walk · Right stick look · RT run · Y get in the car',
  drive_keyboard: 'W gas · S brake and reverse · A/D steer · Space handbrake · F get out',
  drive_touch: 'Left side: steer and gas · Right side: look',
  drive_gamepad: 'RT gas · LT brake · Y get out',
  enter: 'Get in the car',
  leave: 'Get out',
  jump: 'Jump',
  handbrake: 'Handbrake',
  edge: 'The part of the town that is built ends here',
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
  'Textures and plant scans: Poly Haven (CC0). People: MakeHuman community (CC0). Motion: CMU Graphics Lab Motion Capture Database.',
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
  }
}
