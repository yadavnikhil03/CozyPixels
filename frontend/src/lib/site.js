import live from '../data/live.json';

export const GITHUB = 'https://github.com/yadavnikhil03/CozyPixels';
export const DOWNLOAD = `${GITHUB}/releases/latest`;

export const originals = live.filter((w) => w.author === 'CozyPixels');
export const community = live.filter((w) => w.author !== 'CozyPixels');

export const faqs = [
  {
    question: 'How do I use a live wallpaper on Windows 11?',
    answer:
      'Windows has no live wallpapers of its own, so you need an app. Install the free CozyPixels desktop app, open Lively community or Live in the sidebar and press Set as wallpaper. It plays behind your icons and pauses while a full-screen app or game is open.',
  },
  {
    question: 'Can I use wallpapers from Lively Wallpaper?',
    answer:
      'Yes. The app comes with a list of openly licensed ones by the Lively community. If you already have others, choose Import from Lively in the app and pick your Lively library, one wallpaper folder or a zip file. Web pages, videos, GIFs and pictures work.',
  },
  {
    question: 'Do live wallpapers slow my computer down?',
    answer:
      'They use some of your graphics card, more for detailed 3D scenes than for simple ones. They pause when something covers the whole screen. If you work on battery, a still wallpaper on a timer uses the least.',
  },
  {
    question: 'Are community wallpapers safe to run?',
    answer:
      'Each one is checked against a fingerprint of the version we tried, then runs in a closed box: it cannot open your files, reach the internet or talk to the app.',
  },
  {
    question: 'Can I use these on my phone?',
    answer:
      'The still ones, yes. Open the collection on your phone, pick one and press Download, then set it from your photos. Live wallpapers need the desktop app.',
  },
  {
    question: 'Is it really free?',
    answer:
      'Yes, with no account and no ads. The code is open source under the MIT license. The pictures belong to the people who made them and are for personal use.',
  },
];
