import geminiUrl from './brand/gemini.svg'; import swuUrl from './brand/swumkt.webp';
import { EYES } from './logo';
import { PROMPTS } from './tools/ai';
import { btn, chips, h } from './ui';
/** The joke section. Every Meitu figure is from its own store pages, read on 26 December 2026: check them again before changing the date. */
const APPLE = 'https://apps.apple.com/us/app/meitu-photo-video-editor/id416048305', PLAY = 'https://play.google.com/store/apps/details?id=com.mt.mtxx.mtxx&hl=en';
const ROWS: [string, string, string, string][] = [
  ['ขนาดแอป', '939 MB', 'ราว 32 MB', 'โหลดครบทุกอย่างแล้วนะ ที่เหลือเก็บไว้ถ่ายแมว'],
  ['โฆษณา', 'มี', 'ไม่มี', 'ไม่ใช่เพราะเราใจดี แพนด้าหาสปอนเซอร์ไม่ได้'],
  ['ซื้อเพิ่มในแอป', 'มี', 'ไม่มี', 'ปุ่มจ่ายเงินเราทำไม่เป็น'],
  ['ข้อมูลที่แอปอาจเก็บ', 'ข้อมูลส่วนตัว การเงิน และอีก 6 ประเภท', 'ไม่เก็บ', 'เราไม่รู้ด้วยซ้ำว่าคุณแต่งรูปอยู่'],
  ['ฟิลเตอร์', 'หลักร้อย', '35 + สุ่มอีกเกือบล้านสูตร', 'ชื่อฟิลเตอร์ก็สุ่ม เจอ Sleepy Durian อย่าตกใจ'],
];
export function brag() {
  const link = (t: string, href: string) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
  return h('section', { class: 'brag', lang: 'th' }, h('h2', {}, 'ดีกว่า Meitu*'), h('p', { class: 'sub' }, '*ในหัวข้อที่เราเลือกมาเอง'),
    h('table', {}, h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, h('i', { html: EYES.tired }), 'Meitu'), h('th', { scope: 'col' }, h('i', { html: EYES.awake }), 'meetu'))), h('tbody', {}, ...ROWS.map(([a, b, c, d]) => h('tr', {}, h('th', { scope: 'row' }, a), h('td', {}, b), h('td', {}, h('strong', {}, c), h('small', {}, d)))))),
    h('div', { class: 'lose' }, h('h3', {}, 'ข้อที่เรายอม'), h('p', {}, 'เขามีรีวิว 4.8 ดาวจากคนกว่าล้าน ยอดโหลดเกิน 100 ล้าน และแต่ง Live Photo ได้ ส่วนเรามีแพนด้าอดนอนหนึ่งตัว')),
    h('p', { class: 'note' }, 'meetu เป็นงานล้อเลียนเพื่อการศึกษา แจกฟรี ไม่ได้ทำโดยหรือเกี่ยวข้องกับ Meitu ข้อมูลของ Meitu มาจาก ', link('App Store', APPLE), ' และ ', link('Google Play', PLAY), ' วันที่ 26 ธันวาคม 2569 เครื่องหมายการค้าเป็นของเจ้าของ รวมถึง Gemini และ Nano Banana ของ Google ที่ไม่ได้รู้เห็นกับมุกนี้'));
}

/** What people type on their own, next to what meetu really sends for the same wish. */
const TALK: [string, string, string, string][] = [
  ['aihair', 'เปลี่ยนทรงผม', 'ทำผมให้หน่อย เอาสวยๆ', 'ได้ผมสวยจริง แต่หน้าเป็นใครไม่รู้'], ['aioutfit', 'เปลี่ยนชุด', 'ใส่สูทให้ที', 'ได้สูท แถมคนใหม่มาใส่สูท'],
  ['aiscene', 'เปลี่ยนฉาก', 'อยากไปทะเล', 'ได้ไปทะเล แต่เงาตกคนละทิศกับพระอาทิตย์'], ['aiface', 'แก้หน้าหลับตา', 'ช่วยลืมตาให้หน่อย', 'ลืมตาแล้ว ลืมหน้าเดิมด้วย'],
];
export function gemini(go: (id: string) => () => void) {
  const you = h('p', {}), bad = h('small', {}), panda = h('p', { lang: 'en' }); let cur = 0; const show = (i: number) => { cur = i; const [id, , a, b] = TALK[i]; you.textContent = `"${a}"`; bad.textContent = `ผลที่เสี่ยงจะเจอ: ${b}`; panda.textContent = PROMPTS[id]; panda.scrollTop = 0; }; show(0);
  return h('section', { class: 'gem', lang: 'th' }, h('h2', {}, 'จะใช้ Meitu ไปทำไม ในเมื่อเรามี ', h('em', {}, h('img', { src: geminiUrl, alt: '' }), 'Gemini')), h('p', {}, 'แถมมีแพนด้าช่วยพิมพ์ prompt ให้เป๊ะ ยิ่งกว่า Meitu* คุณแค่จิ้มเลือก ที่เหลือแพนด้าอดนอนพิมพ์ให้เอง'),
    chips(TALK.map((t, v) => ({ v, label: t[1] })), 0, show), h('div', { class: 'talk' }, h('div', { class: 'you' }, h('small', {}, 'คุณพิมพ์เอง'), you, bad), h('div', { class: 'panda' }, h('small', {}, 'แพนด้าพิมพ์ให้ (ข้อความจริงที่ส่ง)'), panda)),
    btn('ให้แพนด้าพิมพ์ให้', () => go(TALK[cur][0])(), 'pri wide', 'aiedit'), h('p', { class: 'note' }, '*วัดโดยแพนด้าตัวเดียวกับที่เขียนประโยคนี้ ใช้ Gemini ในบัญชีของคุณเอง ฟรีตามโควตาที่ Google ให้ รูปจะส่งไป Google เมื่อคุณกดส่งเท่านั้น'));
}
/** Who it is for and what it runs on. The Google names say which AI is used, not that Google takes part. */
export const badges = () => h('section', { class: 'marks', lang: 'th' }, h('a', { href: 'https://swumkt.org', target: '_blank', rel: 'noopener' }, h('small', {}, 'ทำเพื่อการศึกษา'), h('img', { src: swuUrl, alt: 'SWUMKT สาขาการตลาด มหาวิทยาลัยศรีนครินทรวิโรฒ' })), h('div', {}, h('small', {}, 'AI ที่ใช้'), h('p', {}, h('span', {}, h('img', { src: geminiUrl, alt: '' }), 'Gemini'), h('span', {}, h('i', { 'aria-hidden': 'true' }, '🍌'), 'Nano Banana'))));
