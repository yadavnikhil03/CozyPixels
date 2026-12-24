/**
 * Reads the files a Lively wallpaper comes with. The app uses this for imported wallpapers and
 * `backend/lively.js` uses it to build the list.
 */

/** Lively accepts comments and trailing commas, so some authors use them. */
export function parse(text) {
  const plain = String(text).replace(/^\uFEFF/, '');
  try {
    return JSON.parse(plain);
  } catch {
    return JSON.parse(plain.replace(/^\s*\/\/.*$|\/\*[\s\S]*?\*\//gm, '').replace(/,(\s*[}\]])/g, '$1'));
  }
}

const folderOf = (file) => file.slice(0, Math.max(0, file.lastIndexOf('/')));
const nameOf = (file) => file.slice(file.lastIndexOf('/') + 1);

/** Keeps the settings a person can change, in one simple shape. */
export function readSettings(properties, files, label = (text) => String(text).trim()) {
  return Object.entries(properties).flatMap(([name, p]) => {
    const base = { name, label: label(p.text ?? name), value: p.value };
    switch (p.type) {
      case 'slider':
        return { ...base, type: 'slider', min: p.min, max: p.max, step: p.step ?? (Number.isInteger(p.value) && p.max - p.min > 2 ? 1 : (p.max - p.min) / 100) };
      case 'checkbox':
      case 'color':
      case 'textbox':
        return { ...base, type: p.type };
      case 'dropdown':
        return { ...base, type: 'dropdown', options: p.items.map((item, value) => ({ label: label(item), value })) };
      case 'folderDropdown': {
        const allowed = (p.filter ?? '*').split('|').map((f) => f.replace('*', '').toLowerCase());
        const choices = files.filter((f) => folderOf(f) === p.folder && allowed.some((ext) => f.toLowerCase().endsWith(ext)));
        return { ...base, type: 'dropdown', value: `${p.folder}/${p.value}`, options: choices.map((f) => ({ label: nameOf(f), value: f })) };
      }
      default:
        return [];
    }
  });
}
