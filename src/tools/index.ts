import type { Tool } from '../editor';
import { BEAUTY } from './beauty'; import { EDIT } from './edit'; import { CREATE } from './create'; import { AI } from './ai'; import { art, care, figure, flash, hd, idphoto } from './more';
export const GROUPS = [{ name: 'Edit', icon: 'auto' }, { name: 'Retouch', icon: 'face' }, { name: 'AI', icon: 'aiedit' }];
/** Put new tools next to the ones they belong with. */
const after = (l: Tool[], id: string, ...t: Tool[]) => { const i = l.findIndex(x => x.id === id) + 1; return [...l.slice(0, i), ...t, ...l.slice(i)]; };
export const TOOLS: Tool[] = [...after(after(BEAUTY, 'heal', figure), 'hair', care), ...after(EDIT, 'filter', flash, hd), ...after(CREATE, 'cutout', art, idphoto), ...AI];
