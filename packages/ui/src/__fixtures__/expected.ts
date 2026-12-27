// Values written a second time, or made up, so that a changed token or rule fails a test. The values
// that the design gives are read from design/iraven/ by tokens.test.ts.
const words = (s: string) => s.split(' ');

/** What the design leaves to this package. */
export const scales: string[] = [
  '--text-name: 21px;',
  '--text-name--line-height: 28px;',
  '--text-number: 32px;',
  '--text-number--line-height: 36px;',
  '--font-weight-bold: 700;',
  '--motion-ease: ease-out;',
  '--width-sidebar: 220px;',
  '--width-rail: 48px;',
  '--width-read: 560px;',
  '--control-height: 32px;',
  '--control-height: 44px;',
  '--table-row-height: 40px;',
  '--table-row-height: 52px;',
];

export const colours = {
  black: '#000000',
  white: '#ffffff',
  grey: '#767676',
  ink: '#0c2029',
  fallback: '#ff8a5c',
  near: '#ff8b5d',
  /**
   * Colours a customer may set. The last four are for the test brands: the design names the brands and
   * the ground of each, and no colour to set, so each has the deep colour of its ground.
   */
  brands: {
    'pale yellow': '#fff6bf',
    yellow: '#ffff00',
    red: '#ff0000',
    green: '#00ff00',
    blue: '#0000ff',
    black: '#000000',
    white: '#ffffff',
    'the grey that neither word is read on': '#7a7a7a',
    'a middle blue': '#5b7fa6',
    'the old petrol': '#17617c',
    'the default': '#ff8a5c',
    Aviary: '#0c3442',
    Preen: '#5b2a78',
    Skein: '#0e625c',
    iRaven: '#ff8a5c',
  },
  invalid: ['', 'red', '#12', '#gggggg', '#17617c;x', 'url(https://a.example/x)', '#17617c\n'],
  hard: words('#ffffff #000000 #ffff00 #777777 #808080 #ff0000 #00ff00 #0000ff'),
};
