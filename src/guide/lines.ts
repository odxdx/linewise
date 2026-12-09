/**
 * What Lino, the highlighter pen, says. One line per click, in order, then around again.
 * English and Egyptian Arabic, mixed. Edit freely: everything is local, nothing is generated.
 */
export type Line = { text: string; lang: 'en' | 'ar-EG' }

const en = (text: string): Line => ({ text, lang: 'en' })
const ar = (text: string): Line => ({ text, lang: 'ar-EG' })

/** said on the first hover or click of a visit */
export const HELLO = en('Hi, I’m Lino. I highlight code until it makes sense. Sometimes that takes a while.')

export const LINES: Line[] = [
  en('Paste any JavaScript. I’ll read it line by line, like a very patient teacher.'),
  ar('الكود مش شغال؟ تعالى نقراه سطر سطر الأول.'),
  en('That lone } on its own line? It just closes something. Every line gets a job here.'),
  ar('أنا قلم هايلايتر، بس فاهم في الـ JavaScript أكتر من ناس كتير.'),
  en('No AI in here. Just rules, a syntax tree and a lot of orange ink.'),
  ar('اضغط على مصري فوق، وأنا أشرحلك بالبلدي.'),
  en('Everything has one job. Except me. I explain all the jobs.'),
  ar('الـ await ده معناه استنى شوية. زي ما إنت مستني الكود يشتغل.'),
  en('Your code never leaves this page. I don’t gossip. I’m a pen.'),
  ar('براحة على الغطا يا باشا، ده بيقع لوحده.'),
  en('Try the React example. useState sounds scary. It isn’t.'),
  ar('لو فهمت كل سطر، يبقى إنت كده سنيور. تقريبًا.'),
  en('I highlighted the important line. It was all of them.'),
]
