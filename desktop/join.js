// focusX 1.0.0 opened a second, empty study log when it ran from its folder with the electron package of Arch Linux.
// This brings that log home once: nothing you studied is lost, and your friend looks the way you last saw it.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Store } from '../server.js';

const LOOK = ['friend', 'outfit', 'you', 'met', 'theme', 'marker'];
const pick = (from, keys) => Object.fromEntries(keys.filter((k) => from?.[k] !== undefined).map((k) => [k, from[k]]));
const age = (file) => stat(file).then((s) => s.mtimeMs, () => 0);

/** Both logs in one. later: the other log was used last, so its look counts. */
export function join(mine, other, later = true) {
  const subjects = [...mine.subjects ?? []];
  const known = new Map();            // the other log's subject ids, and what they are called here
  for (const s of other.subjects ?? []) {
    const same = subjects.find((m) => m.id === s.id || m.name.trim().toLowerCase() === s.name.trim().toLowerCase());
    if (!same) subjects.push({ ...s, slot: subjects.length });
    known.set(s.id, (same ?? s).id);
  }
  const home = (block) => block && { ...block, subjectId: known.get(block.subjectId) ?? block.subjectId };
  const both = (list, key, theirs = other[list] ?? []) => {
    const here = new Set((mine[list] ?? []).map((x) => x[key]));
    return [...mine[list] ?? [], ...theirs.filter((x) => !here.has(x[key]))];
  };
  const [last, first] = later ? [other, mine] : [mine, other];
  return {
    ...other, ...mine,
    rev: mine.rev ?? 0,
    subjects,
    blocks: both('blocks', 'id', (other.blocks ?? []).map(home)).sort((a, b) => a.start - b.start),
    breaks: both('breaks', 'start').sort((a, b) => a.start - b.start),
    thoughts: both('thoughts', 'at').sort((a, b) => a.at - b.at),
    settings: { ...other.settings, ...mine.settings, ...pick(first.settings, LOOK), ...pick(last.settings, LOOK) },
    calibration: last.calibration ?? first.calibration ?? null,
    draft: mine.draft ?? home(other.draft) ?? null,
  };
}

/** Joins the log in strayFolder into the one in folder, once. Says if there was something to bring. The other log stays where it is. */
export async function bringHome(folder, strayFolder) {
  const mark = path.join(folder, 'joined');
  if (await age(mark)) return false;
  const [mine, stray] = [new Store(folder), new Store(strayFolder)];
  const other = await stray.read();
  const used = !!(other.settings?.met || other.subjects?.length || other.blocks?.length);
  if (used) {
    const { ok } = await mine.write(join(await mine.read(), other, await age(stray.path) > await age(mine.path)));
    if (!ok) return false;
  }
  await mkdir(folder, { recursive: true });
  await writeFile(mark, 'The study log that focusX 1.0.0 kept in another folder has been added to this one.\n');
  return used;
}
