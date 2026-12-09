/**
 * Linewise's explainer: parses JavaScript or TypeScript (JSX too) with @babel/parser and writes one
 * plain-language note per line, in English or Egyptian Arabic. No AI and no server: every sentence
 * comes from the rules below, so the same code always gets the same explanation.
 *
 * Notes mark code between CODE_OPEN and CODE_CLOSE (private-use characters, so code with backticks is safe);
 * the UI turns those into <code>.
 */
import { parse } from '@babel/parser'
import type * as B from '@babel/types'

export type Lang = 'en' | 'ar'
export type Line = { n: number; code: string; notes: string[]; kind: 'code' | 'blank' | 'comment' | 'close' }
export type Result = { lines: Line[]; error?: string }
export const CODE_OPEN = ''
export const CODE_CLOSE = ''

let L: Lang = 'en'
let SRC = ''
const tr = (en: string, ar: string) => (L === 'en' ? en : ar)

/* ---------- small helpers ---------- */

const isNode = (v: unknown): v is B.Node => !!v && typeof v === 'object' && typeof (v as B.Node).type === 'string'
const line = (n: B.Node) => n.loc!.start.line
const src = (n: B.Node) => SRC.slice(n.start!, n.end!)
/** a node's code, on one line and cut short, in backticks */
const c = (n: B.Node, max = 40) => {
  const s = src(n).replace(/\s+/g, ' ').trim()
  return code(s.length > max ? s.slice(0, max - 1) + '…' : s)
}
const code = (s: string) => CODE_OPEN + s + CODE_CLOSE
const list = (items: string[]) => {
  if (items.length <= 1) return items.join('')
  const and = tr(' and ', ' و')
  return items.slice(0, -1).join(', ') + and + items[items.length - 1]
}
const cap = (s: string) => (L === 'en' ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const sentence = (s: string) => {
  const t = cap(s.trim())
  return marks(/[.!?:؟]$/.test(t) ? t : t + '.')
}
/** backticks written in the sentences below become code markers; code already marked is left alone */
const marks = (s: string) =>
  s
    .split(new RegExp(`(${CODE_OPEN}[^${CODE_CLOSE}]*${CODE_CLOSE})`))
    .map((part) => (part.startsWith(CODE_OPEN) ? part : part.replace(/`([^`]+)`/g, CODE_OPEN + '$1' + CODE_CLOSE)))
    .join('')
/** quoted human text, kept in its own direction inside an Arabic sentence */
const quote = (s: string) => '"⁨' + s + '⁩"'

/** the name a call is made on: `fetch`, `user.save`, `arr.map` */
const calleeName = (n: B.Node): string => {
  if (n.type === 'Identifier') return n.name
  if (n.type === 'MemberExpression' || n.type === 'OptionalMemberExpression') {
    const prop = n.property.type === 'Identifier' ? n.property.name : '[…]'
    return calleeName(n.object) + '.' + prop
  }
  if (n.type === 'ThisExpression') return 'this'
  if (n.type === 'Super') return 'super'
  return '…'
}

function params(ps: B.Node[]): string {
  if (!ps.length) return tr('takes nothing', 'مش بتاخد حاجة')
  const names = ps.map((p) => {
    const base = p.type === 'AssignmentPattern' ? p.left : p.type === 'TSParameterProperty' ? p.parameter : p
    const name = base.type === 'Identifier' ? code(base.name) : c(base, 30)
    return p.type === 'AssignmentPattern' ? name + tr(` (default ${c(p.right, 20)})`, ` (لو مش موجودة تبقى ${c(p.right, 20)})`) : name
  })
  return tr('takes ', 'بتاخد ') + list(names)
}

/* ---------- describing values (short noun phrases) ---------- */

const OPS: Record<string, [string, string]> = {
  '===': ['is equal to', 'بيساوي'],
  '==': ['is equal to', 'بيساوي'],
  '!==': ['is not equal to', 'مش بيساوي'],
  '!=': ['is not equal to', 'مش بيساوي'],
  '>': ['is greater than', 'أكبر من'],
  '<': ['is less than', 'أصغر من'],
  '>=': ['is at least', 'أكبر من أو بيساوي'],
  '<=': ['is at most', 'أصغر من أو بيساوي'],
  '+': ['plus', 'زائد'],
  '-': ['minus', 'ناقص'],
  '*': ['times', 'مضروب في'],
  '/': ['divided by', 'مقسوم على'],
  '%': ['remainder after dividing by', 'باقي القسمة على'],
  '**': ['to the power of', 'أُس'],
  in: ['exists as a key in', 'موجود كمفتاح في'],
  instanceof: ['is an instance of', 'معمول من'],
}

function d(n: B.Node | null | undefined, depth = 0): string {
  if (!n) return ''
  if (depth > 2) return c(n)
  switch (n.type) {
    case 'Identifier':
      return n.name === 'undefined' ? tr('`undefined` (no value)', '`undefined` (مفيش قيمة)') : code(n.name)
    case 'StringLiteral':
      return tr(`the text ${c(n, 36)}`, `النص ${c(n, 36)}`)
    case 'NumericLiteral':
    case 'BigIntLiteral':
      return c(n)
    case 'BooleanLiteral':
      return code(String(n.value))
    case 'NullLiteral':
      return tr('`null` (nothing)', '`null` (ولا حاجة)')
    case 'RegExpLiteral':
      return tr(`the text pattern ${c(n)}`, `نمط بحث ${c(n)}`)
    case 'TemplateLiteral':
      return n.expressions.length
        ? tr(`a text that fills in ${list(n.expressions.slice(0, 3).map((e) => c(e, 20)))}: ${c(n, 36)}`, `نص بيتملي فيه ${list(n.expressions.slice(0, 3).map((e) => c(e, 20)))}: ${c(n, 36)}`)
        : tr(`the text ${c(n, 36)}`, `النص ${c(n, 36)}`)
    case 'ThisExpression':
      return tr('`this` (the current object)', '`this` (الأوبجكت الحالي)')
    case 'MemberExpression':
    case 'OptionalMemberExpression':
      if (n.property.type === 'Identifier' && n.property.name === 'length' && !n.computed)
        return tr(`the length of ${c(n.object)}`, `طول ${c(n.object)}`)
      if (n.computed) return tr(`item ${c(n.property, 20)} of ${c(n.object)}`, `العنصر ${c(n.property, 20)} من ${c(n.object)}`)
      return c(n)
    case 'CallExpression':
    case 'OptionalCallExpression':
      return callPhrase(n, false)
    case 'NewExpression':
      return tr(`a new ${c(n.callee)}`, `${c(n.callee)} جديد`) + (n.arguments.length ? tr(` made from ${list(n.arguments.slice(0, 3).map((a) => d(a, depth + 1)))}`, ` معمول من ${list(n.arguments.slice(0, 3).map((a) => d(a, depth + 1)))}`) : '')
    case 'AwaitExpression':
      return tr(`${d(n.argument, depth + 1)}, after waiting for it to finish`, `${d(n.argument, depth + 1)}، بعد ما يستنى لحد ما يخلص`)
    case 'ArrowFunctionExpression':
    case 'FunctionExpression':
      return fnPhrase(n)
    case 'ObjectExpression': {
      if (!n.properties.length) return tr('an empty object', 'أوبجكت فاضي')
      const keys = n.properties.map((p) =>
        p.type === 'SpreadElement' ? tr(`everything in ${c(p.argument, 20)}`, `كل اللي في ${c(p.argument, 20)}`) : p.key.type === 'Identifier' ? code(p.key.name) : c(p.key, 20),
      )
      return tr(`an object with ${list(keys.slice(0, 4))}${keys.length > 4 ? ` and ${keys.length - 4} more` : ''}`, `أوبجكت فيه ${list(keys.slice(0, 4))}${keys.length > 4 ? ` و${keys.length - 4} كمان` : ''}`)
    }
    case 'ArrayExpression':
      return n.elements.length
        ? tr(`a list of ${n.elements.length} item${n.elements.length > 1 ? 's' : ''}: ${c(n, 36)}`, `ليستة فيها ${n.elements.length} ${n.elements.length > 1 && n.elements.length < 11 ? 'عناصر' : 'عنصر'}: ${c(n, 36)}`)
        : tr('an empty list', 'ليستة فاضية')
    case 'BinaryExpression': {
      const op = OPS[n.operator]
      if (!op) return c(n)
      return `${d(n.left, depth + 1)} ${tr(op[0], op[1])} ${d(n.right, depth + 1)}`
    }
    case 'LogicalExpression':
      if (n.operator === '??')
        return tr(`${d(n.left, depth + 1)}, or ${d(n.right, depth + 1)} if that is missing`, `${d(n.left, depth + 1)}، ولو مش موجود يبقى ${d(n.right, depth + 1)}`)
      return `${d(n.left, depth + 1)} ${n.operator === '&&' ? tr('and', 'و') : tr('or', 'أو')} ${d(n.right, depth + 1)}`
    case 'UnaryExpression':
      if (n.operator === '!') return tr(`not ${d(n.argument, depth + 1)}`, `مش ${d(n.argument, depth + 1)}`)
      if (n.operator === 'typeof') return tr(`the type of ${d(n.argument, depth + 1)}`, `نوع ${d(n.argument, depth + 1)}`)
      return c(n)
    case 'ConditionalExpression':
      return tr(
        `${d(n.consequent, depth + 1)} if ${d(n.test, depth + 1)}, otherwise ${d(n.alternate, depth + 1)}`,
        `${d(n.consequent, depth + 1)} لو ${d(n.test, depth + 1)}، غير كده ${d(n.alternate, depth + 1)}`,
      )
    case 'SpreadElement':
      return tr(`everything in ${d(n.argument, depth + 1)}`, `كل اللي في ${d(n.argument, depth + 1)}`)
    case 'JSXElement': {
      const name = src(n.openingElement.name)
      return tr(`the ${code('<' + name + '>')} element`, `عنصر ${code('<' + name + '>')}`)
    }
    case 'JSXFragment':
      return tr('a group of elements (a fragment)', 'مجموعة عناصر (fragment)')
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
    case 'ParenthesizedExpression':
      return d(n.expression, depth)
    case 'AssignmentExpression':
      return c(n)
    default:
      return c(n)
  }
}

function fnPhrase(n: B.ArrowFunctionExpression | B.FunctionExpression | B.ObjectMethod | B.ClassMethod): string {
  const head = (n.async ? tr('an async function that ', 'دالة async ') : tr('a function that ', 'دالة ')) + params(n.params)
  if (n.type === 'ArrowFunctionExpression' && n.body.type !== 'BlockStatement')
    return head + tr(` and gives back ${d(n.body, 1)}`, ` وبترجّع ${d(n.body, 1)}`)
  return head
}

/* ---------- calls: the commonest line in any codebase ---------- */

function callPhrase(n: B.CallExpression | B.OptionalCallExpression, asStatement: boolean): string {
  const name = calleeName(n.callee)
  const args = n.arguments
  const a = (i: number) => d(args[i], 1)
  const obj = n.callee.type === 'MemberExpression' || n.callee.type === 'OptionalMemberExpression' ? c(n.callee.object, 28) : ''
  const method = name.split('.').pop()!
  const fnArg = args[0] && (args[0].type === 'ArrowFunctionExpression' || args[0].type === 'FunctionExpression') ? args[0] : null
  const itemName = fnArg?.params[0] ? c(fnArg.params[0], 16) : tr('each item', 'كل عنصر')

  if (name === 'console.log' || name === 'console.info') return tr(`prints ${list(args.map((_, i) => a(i)))} to the console`, `بيطبع ${list(args.map((_, i) => a(i)))} في الكونسول`)
  if (name === 'console.error' || name === 'console.warn') return tr(`prints ${list(args.map((_, i) => a(i)))} to the console as a warning`, `بيطبع ${list(args.map((_, i) => a(i)))} في الكونسول كتحذير`)
  if (name === 'fetch')
    return asStatement
      ? tr(`asks the server at ${a(0)} for data (a network request)`, `بيطلب داتا من السيرفر على ${a(0)}`)
      : tr(`the server's answer to a request for ${a(0)}`, `رد السيرفر على طلب ${a(0)}`)
  if (name === 'Math.sqrt') return tr(`the square root of ${a(0)}`, `الجذر التربيعي لـ ${a(0)}`)
  if (name === 'Math.abs') return tr(`${a(0)} without its minus sign`, `${a(0)} من غير علامة السالب`)
  if (name === 'JSON.parse') return tr(`turns the JSON text ${a(0)} into a real object`, `بيحوّل نص الـ JSON ${a(0)} لأوبجكت حقيقي`)
  if (name === 'JSON.stringify') return tr(`turns ${a(0)} into JSON text`, `بيحوّل ${a(0)} لنص JSON`)
  if (name === 'setTimeout') return tr(`waits ${args[1] ? c(args[1]) + ' ms' : 'a moment'}, then runs ${fnArg ? 'the function' : a(0)} once`, `بيستنى ${args[1] ? c(args[1]) + ' ms' : 'شوية'} وبعدين يشغّل ${fnArg ? 'الدالة' : a(0)} مرة واحدة`)
  if (name === 'setInterval') return tr(`runs ${fnArg ? 'the function' : a(0)} again every ${args[1] ? c(args[1]) + ' ms' : 'few moments'}`, `بيشغّل ${fnArg ? 'الدالة' : a(0)} كل ${args[1] ? c(args[1]) + ' ms' : 'شوية'}`)
  if (name === 'require') return tr(`loads ${a(0)}`, `بيحمّل ${a(0)}`)
  if (name === 'parseInt' || name === 'Number' || name === 'parseFloat') return tr(`turns ${a(0)} into a number`, `بيحوّل ${a(0)} لرقم`)
  if (name === 'String') return tr(`turns ${a(0)} into text`, `بيحوّل ${a(0)} لنص`)
  if (name === 'Object.keys') return tr(`the list of keys in ${a(0)}`, `ليستة المفاتيح اللي في ${a(0)}`)
  if (name === 'Object.values') return tr(`the list of values in ${a(0)}`, `ليستة القيم اللي في ${a(0)}`)
  if (name === 'Object.entries') return tr(`the [key, value] pairs of ${a(0)}`, `أزواج [المفتاح، القيمة] اللي في ${a(0)}`)
  if (name === 'Array.isArray') return tr(`whether ${a(0)} is a list`, `هل ${a(0)} ليستة ولا لأ`)
  if (name === 'Math.max' || name === 'Math.min') return tr(`the ${method === 'max' ? 'biggest' : 'smallest'} of ${list(args.map((_, i) => a(i)))}`, `${method === 'max' ? 'أكبر' : 'أصغر'} قيمة من ${list(args.map((_, i) => a(i)))}`)
  if (name === 'Math.round' || name === 'Math.floor' || name === 'Math.ceil') return tr(`${a(0)} rounded ${method === 'floor' ? 'down' : method === 'ceil' ? 'up' : ''} to a whole number`, `${a(0)} متقرّب لأقرب رقم صحيح`)
  if (name === 'Math.random') return tr('a random number between 0 and 1', 'رقم عشوائي بين 0 و 1')
  if (name === 'useState') return tr(`a piece of React state that starts as ${a(0) || '`undefined`'}`, `state في React بتبدأ بـ ${a(0) || '`undefined`'}`)
  if (name === 'useEffect') return tr(`tells React to run the function after the screen updates${args[1] ? (args[1].type === 'ArrayExpression' && !args[1].elements.length ? ', only once at the start' : `, again whenever ${c(args[1])} changes`) : ', after every update'}`, `بيقول لـ React يشغّل الدالة بعد ما الشاشة تتحدّث${args[1] ? (args[1].type === 'ArrayExpression' && !args[1].elements.length ? '، مرة واحدة بس في الأول' : `، وتاني كل ما ${c(args[1])} يتغيّر`) : '، بعد كل تحديث'}`)
  if (name === 'useRef') return tr(`a box (ref) that keeps a value between renders, starting as ${a(0) || '`undefined`'}`, `صندوق (ref) بيحتفظ بقيمة بين الـ renders، بيبدأ بـ ${a(0) || '`undefined`'}`)
  if (name === 'useMemo') return tr('a value React remembers and only recomputes when its inputs change', 'قيمة React بيفتكرها وبيحسبها تاني بس لما مدخلاتها تتغيّر')
  if (name === 'document.querySelector' || name === 'document.getElementById') return tr(`finds the element ${a(0)} on the page`, `بيدوّر على العنصر ${a(0)} في الصفحة`)
  if (name === 'document.querySelectorAll') return tr(`finds every element matching ${a(0)} on the page`, `بيجيب كل العناصر اللي زي ${a(0)} في الصفحة`)

  switch (method) {
    case 'map':
      return tr(`a new list made by changing every item ${itemName} of ${obj}`, `ليستة جديدة معمولة بتغيير كل عنصر ${itemName} في ${obj}`)
    case 'filter':
      return tr(`only the items ${itemName} of ${obj} that pass the test${fnArg && fnArg.body.type !== 'BlockStatement' ? ' ' + c(fnArg.body, 30) : ''}`, `العناصر ${itemName} من ${obj} اللي بتعدّي الشرط${fnArg && fnArg.body.type !== 'BlockStatement' ? ' ' + c(fnArg.body, 30) : ''} بس`)
    case 'find':
      return tr(`the first item ${itemName} of ${obj} that passes the test`, `أول عنصر ${itemName} في ${obj} يعدّي الشرط`)
    case 'some':
      return tr(`whether any item of ${obj} passes the test`, `هل فيه أي عنصر في ${obj} بيعدّي الشرط`)
    case 'every':
      return tr(`whether every item of ${obj} passes the test`, `هل كل العناصر في ${obj} بتعدّي الشرط`)
    case 'forEach':
      return tr(`goes through every item ${itemName} of ${obj} and runs the function on it`, `بيلف على كل عنصر ${itemName} في ${obj} ويشغّل عليه الدالة`)
    case 'reduce':
      return tr(`combines all the items of ${obj} into one value${args[1] ? `, starting from ${d(args[1], 1)}` : ''}`, `بيجمع كل عناصر ${obj} في قيمة واحدة${args[1] ? `، بادئ من ${d(args[1], 1)}` : ''}`)
    case 'push':
      return tr(`adds ${list(args.map((_, i) => a(i)))} to the end of ${obj}`, `بيضيف ${list(args.map((_, i) => a(i)))} في آخر ${obj}`)
    case 'pop':
      return tr(`removes the last item of ${obj}`, `بيشيل آخر عنصر من ${obj}`)
    case 'includes':
      return tr(`whether ${obj} contains ${a(0)}`, `هل ${obj} فيه ${a(0)}`)
    case 'join':
      return tr(`the items of ${obj} glued into one text${args[0] ? ` with ${a(0)} between them` : ''}`, `عناصر ${obj} متلزّقة في نص واحد${args[0] ? ` وبينهم ${a(0)}` : ''}`)
    case 'split':
      return tr(`${obj} cut into a list at every ${a(0)}`, `${obj} متقطّع لليستة عند كل ${a(0)}`)
    case 'trim':
      return tr(`${obj} without spaces at the start and end`, `${obj} من غير مسافات في الأول والآخر`)
    case 'toLowerCase':
    case 'toUpperCase':
      return tr(`${obj} in ${method === 'toLowerCase' ? 'lowercase' : 'uppercase'} letters`, `${obj} بحروف ${method === 'toLowerCase' ? 'صغيرة' : 'كبيرة'}`)
    case 'slice':
      return tr(`a piece of ${obj}${args.length ? ` from position ${a(0)}${args[1] ? ` up to ${a(1)}` : ''}` : ' (a full copy)'}`, `حتة من ${obj}${args.length ? ` من مكان ${a(0)}${args[1] ? ` لحد ${a(1)}` : ''}` : ' (نسخة كاملة)'}`)
    case 'then':
      return tr(`waits for ${obj} to finish, then runs the function with its result`, `بيستنى ${obj} يخلص، وبعدين يشغّل الدالة بالنتيجة`)
    case 'catch':
      return tr(`handles the error if ${obj} fails`, `بيتعامل مع الإيرور لو ${obj} فشل`)
    case 'json':
      return tr(`the body of the response ${obj}, read as JSON`, `محتوى الرد ${obj} مقروء كـ JSON`)
    case 'addEventListener':
      return tr(`listens for ${a(0)} on ${obj} and runs the function each time it happens`, `بيستنى ${a(0)} على ${obj} ويشغّل الدالة كل ما يحصل`)
    case 'removeEventListener':
      return tr(`stops listening for ${a(0)} on ${obj}`, `بيبطّل يستنى ${a(0)} على ${obj}`)
    case 'getItem':
      return tr(`reads ${a(0)} from ${obj}`, `بيقرا ${a(0)} من ${obj}`)
    case 'setItem':
      return tr(`saves ${a(1)} under the name ${a(0)} in ${obj}`, `بيحفظ ${a(1)} باسم ${a(0)} في ${obj}`)
    case 'toFixed':
      return tr(`${obj} as text with ${a(0)} digits after the point`, `${obj} كنص فيه ${a(0)} أرقام بعد العلامة`)
    case 'status':
      return tr(`sets the response status code to ${a(0)}`, `بيحط كود حالة الرد ${a(0)}`)
    case 'send':
      return tr(`sends ${a(0) || 'the response'} back`, `بيبعت ${a(0) || 'الرد'}`)
  }
  if (name.startsWith('set') && /^set[A-Z]/.test(name) && args.length === 1)
    return tr(`updates the state with ${a(0)} (React will redraw)`, `بيحدّث الـ state بـ ${a(0)} (React هيرسم تاني)`)

  const withArgs = args.length ? tr(` with ${list(args.slice(0, 3).map((_, i) => a(i)))}`, ` وبيديها ${list(args.slice(0, 3).map((_, i) => a(i)))}`) : ''
  return asStatement
    ? tr(`calls ${code(name)}${withArgs}`, `بينادي ${code(name)}${withArgs}`)
    : tr(`the result of calling ${code(name)}${withArgs}`, `نتيجة نداء ${code(name)}${withArgs}`)
}

/* ---------- statements: one note each ---------- */

function declarator(kind: string, v: B.VariableDeclarator): string {
  const init = v.init
  const id = v.id
  if (id.type === 'ObjectPattern' || id.type === 'ArrayPattern') {
    const names = (id.type === 'ObjectPattern' ? id.properties : id.elements).filter(Boolean).map((p) => c(p!, 20))
    if (init && init.type === 'CallExpression' && calleeName(init.callee) === 'useState' && id.type === 'ArrayPattern' && names.length === 2)
      return tr(`Creates React state ${names[0]} that starts as ${d(init.arguments[0]) || '`undefined`'}, and ${names[1]} to change it (changing it redraws the screen)`, `بيعمل state في React اسمها ${names[0]} بتبدأ بـ ${d(init.arguments[0]) || '`undefined`'}، و${names[1]} عشان تغيّرها (وتغييرها بيرسم الشاشة تاني)`)
    return id.type === 'ObjectPattern'
      ? tr(`Pulls ${list(names)} out of ${d(init)} into their own ${kind === 'const' ? 'constants' : 'variables'}`, `بيطلّع ${list(names)} من ${d(init)} كل واحد في متغير لوحده`)
      : tr(`Unpacks ${d(init)} into ${list(names)}, in order`, `بيفك ${d(init)} في ${list(names)} بالترتيب`)
  }
  const name = id.type === 'Identifier' ? code(id.name) : c(id)
  const type = id.type === 'Identifier' && id.typeAnnotation && id.typeAnnotation.type === 'TSTypeAnnotation' ? tr(` (type ${c(id.typeAnnotation.typeAnnotation, 24)})`, ` (نوعه ${c(id.typeAnnotation.typeAnnotation, 24)})`) : ''
  if (init && (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression')) {
    const isComponent = id.type === 'Identifier' && /^[A-Z]/.test(id.name)
    return isComponent
      ? tr(`Defines a React component ${name}: ${fnPhrase(init)}, and returns what to show`, `بيعرّف كومبوننت React اسمه ${name}: ${fnPhrase(init)}، وبترجّع اللي يتعرض`)
      : tr(`Defines ${name} as ${fnPhrase(init)}`, `بيعرّف ${name} على إنها ${fnPhrase(init)}`)
  }
  const what =
    kind === 'const'
      ? tr(`Creates a constant ${name}${type}`, `بيعمل ثابت اسمه ${name}${type}`)
      : tr(`Creates a variable ${name}${type}`, `بيعمل متغير اسمه ${name}${type}`)
  if (!init) return what + tr(' with no value yet', ' لسه من غير قيمة')
  return what + tr(` and sets it to ${d(init)}`, ` وبيحط فيه ${d(init)}`)
}

function assignment(e: B.AssignmentExpression): string {
  const left = c(e.left, 30)
  switch (e.operator) {
    case '=':
      return tr(`Sets ${left} to ${d(e.right)}`, `بيخلّي ${left} = ${d(e.right)}`)
    case '+=':
      return tr(`Adds ${d(e.right)} to ${left}`, `بيزوّد ${d(e.right)} على ${left}`)
    case '-=':
      return tr(`Takes ${d(e.right)} away from ${left}`, `بيطرح ${d(e.right)} من ${left}`)
    case '*=':
      return tr(`Multiplies ${left} by ${d(e.right)}`, `بيضرب ${left} في ${d(e.right)}`)
    case '??=':
    case '||=':
      return tr(`Sets ${left} to ${d(e.right)} only if it has no value yet`, `بيحط ${d(e.right)} في ${left} بس لو هو فاضي`)
    default:
      return tr(`Updates ${left} using ${e.operator}`, `بيحدّث ${left} بـ ${e.operator}`)
  }
}

function expressionStatement(e: B.Expression): string {
  if (e.type === 'AwaitExpression') {
    const inner = e.argument.type === 'CallExpression' ? callPhrase(e.argument, true) : d(e.argument)
    return tr(`Waits until this finishes: ${inner}`, `بيستنى لحد ما ده يخلص: ${inner}`)
  }
  if (e.type === 'CallExpression' || e.type === 'OptionalCallExpression') return callPhrase(e, true)
  if (e.type === 'AssignmentExpression') return assignment(e)
  if (e.type === 'UpdateExpression')
    return e.operator === '++' ? tr(`Adds 1 to ${c(e.argument)}`, `بيزوّد 1 على ${c(e.argument)}`) : tr(`Takes 1 away from ${c(e.argument)}`, `بيطرح 1 من ${c(e.argument)}`)
  if (e.type === 'StringLiteral') return tr(`A directive: ${c(e)}`, `تعليمة: ${c(e)}`)
  return tr(`Works out ${d(e)}`, `بيحسب ${d(e)}`)
}

function importNote(n: B.ImportDeclaration): string {
  const from = n.source.value
  const where = /^[./]/.test(from) ? tr(`the file ${code(from)}`, `الملف ${code(from)}`) : tr(`the package ${code(from)}`, `الباكدج ${code(from)}`)
  if (!n.specifiers.length) return tr(`Loads ${where} (for its side effects, like styles)`, `بيحمّل ${where} (عشان تأثيره، زي الستايلات)`)
  const names = n.specifiers.map((s) =>
    s.type === 'ImportDefaultSpecifier' ? code(s.local.name) : s.type === 'ImportNamespaceSpecifier' ? tr(`everything as ${code(s.local.name)}`, `كل حاجة باسم ${code(s.local.name)}`) : code(s.local.name),
  )
  const types = n.importKind === 'type' ? tr(' (types only, gone when it runs)', ' (أنواع بس، بتختفي وقت التشغيل)') : ''
  return tr(`Brings in ${list(names)} from ${where}${types}`, `بيجيب ${list(names)} من ${where}${types}`)
}

type Add = (ln: number, note: string) => void

function statement(n: B.Node, add: Add, ctx: { elseIf?: boolean }): void {
  const at = line(n)
  switch (n.type) {
    case 'ImportDeclaration':
      return add(at, importNote(n))
    case 'VariableDeclaration':
      for (const v of n.declarations) add(line(v), declarator(n.kind, v))
      return
    case 'FunctionDeclaration': {
      const name = n.id ? code(n.id.name) : tr('a function', 'دالة')
      const component = n.id && /^[A-Z]/.test(n.id.name)
      return add(
        at,
        component
          ? tr(`Defines a React component ${name} that ${params(n.params)}; it returns what to show on screen`, `بيعرّف كومبوننت React اسمه ${name} ${params(n.params)}، وبيرجّع اللي يتعرض على الشاشة`)
          : tr(`Defines ${n.async ? 'an async function' : 'a function'} ${name} that ${params(n.params)}`, `بيعرّف ${n.async ? 'دالة async' : 'دالة'} اسمها ${name} ${params(n.params)}`) +
              (n.async ? tr(' (it can wait for slow work with `await`)', ' (تقدر تستنى الشغل البطيء بـ `await`)') : ''),
      )
    }
    case 'ClassDeclaration':
      return add(at, tr(`Defines a class ${code(n.id?.name ?? '…')}${n.superClass ? `, based on ${c(n.superClass)}` : ''}: a blueprint for making objects`, `بيعرّف كلاس ${code(n.id?.name ?? '…')}${n.superClass ? ` مبني على ${c(n.superClass)}` : ''}: قالب بنعمل منه أوبجكتس`))
    case 'ClassMethod': {
      const name = c(n.key, 24)
      if (n.kind === 'constructor') return add(at, tr(`The constructor: runs when a new object is made; it ${params(n.params)}`, `الـ constructor: بيشتغل لما أوبجكت جديد يتعمل، و${params(n.params)}`))
      if (n.kind === 'get') return add(at, tr(`A getter ${name}: reading it runs this code`, `getter اسمه ${name}: قراءته بتشغّل الكود ده`))
      if (n.kind === 'set') return add(at, tr(`A setter ${name}: assigning to it runs this code`, `setter اسمه ${name}: لما تحط فيه قيمة الكود ده بيشتغل`))
      return add(at, tr(`A ${n.static ? 'static ' : ''}method ${name} that ${params(n.params)}`, `ميثود ${n.static ? 'static ' : ''}اسمها ${name} ${params(n.params)}`))
    }
    case 'ClassProperty':
      return add(at, n.value ? tr(`A property ${c(n.key, 24)}, starting as ${d(n.value)}`, `خاصية اسمها ${c(n.key, 24)} بتبدأ بـ ${d(n.value)}`) : tr(`A property ${c(n.key, 24)}`, `خاصية اسمها ${c(n.key, 24)}`))
    case 'ReturnStatement':
      if (!n.argument) return add(at, tr('Stops the function here (gives back nothing)', 'بيوقف الدالة هنا (من غير ما يرجّع حاجة)'))
      if (n.argument.type === 'JSXElement' || n.argument.type === 'JSXFragment' || (n.argument.type === 'ParenthesizedExpression' && n.argument.expression.type.startsWith('JSX')))
        return add(at, tr(`Gives back what to show on screen: ${d(n.argument)}`, `بيرجّع اللي يتعرض على الشاشة: ${d(n.argument)}`))
      return add(at, tr(`Gives back ${d(n.argument)} and leaves the function`, `بيرجّع ${d(n.argument)} ويخرج من الدالة`))
    case 'IfStatement': {
      const below = n.consequent.type === 'BlockStatement' || line(n.consequent) !== at
      const then = below ? tr('; if so, runs the code below', '، ولو آه بيشغّل الكود اللي تحت') : tr('. If so:', '. لو آه:')
      add(at, (ctx.elseIf ? tr(`Otherwise, checks if ${d(n.test)}`, `غير كده، بيشوف لو ${d(n.test)}`) : tr(`Checks if ${d(n.test)}`, `بيشوف لو ${d(n.test)}`)) + then)
      if (n.alternate && n.alternate.type !== 'IfStatement') add(elseLine(n), tr('Otherwise (else), runs this instead', 'غير كده (else)، بيشغّل ده بداله'))
      return
    }
    case 'ForStatement':
      return add(at, tr(`A loop: starts with ${n.init ? c(n.init, 24) : 'nothing'}, repeats while ${n.test ? d(n.test) : 'forever'}, and after each round does ${n.update ? c(n.update, 20) : 'nothing'}`, `لوب: بيبدأ بـ ${n.init ? c(n.init, 24) : 'ولا حاجة'}، وبيكرر طول ما ${n.test ? d(n.test) : 'على طول'}، وبعد كل لفة ${n.update ? c(n.update, 20) : 'مفيش'}`))
    case 'ForOfStatement':
      return add(at, tr(`Goes through each item of ${d(n.right)}, one at a time, calling it ${loopVar(n.left)}`, `بيلف على كل عنصر في ${d(n.right)} واحد واحد، وبيسمّيه ${loopVar(n.left)}`))
    case 'ForInStatement':
      return add(at, tr(`Goes through each key of ${d(n.right)}, calling it ${loopVar(n.left)}`, `بيلف على كل مفتاح في ${d(n.right)} وبيسمّيه ${loopVar(n.left)}`))
    case 'WhileStatement':
      return add(at, tr(`Repeats the code below as long as ${d(n.test)}`, `بيكرر الكود اللي تحت طول ما ${d(n.test)}`))
    case 'DoWhileStatement':
      add(at, tr('Runs the code below once, then repeats it while the check at the end holds', 'بيشغّل الكود اللي تحت مرة، وبعدين يكرره طول ما الشرط اللي في الآخر صح'))
      return add(line(n.test), tr(`Keeps repeating while ${d(n.test)}`, `بيفضل يكرر طول ما ${d(n.test)}`))
    case 'SwitchStatement':
      return add(at, tr(`Compares ${d(n.discriminant)} with each case below`, `بيقارن ${d(n.discriminant)} بكل case تحت`))
    case 'SwitchCase':
      return add(at, n.test ? tr(`If it equals ${d(n.test)}, runs from here`, `لو بيساوي ${d(n.test)}، بيشغّل من هنا`) : tr('If no case matched, runs this (default)', 'لو مفيش case اتطابق، بيشغّل ده (default)'))
    case 'BreakStatement':
      return add(at, tr('Stops the loop or switch right here', 'بيوقف اللوب أو الـ switch هنا'))
    case 'ContinueStatement':
      return add(at, tr('Skips the rest of this round and jumps to the next one', 'بيسيب باقي اللفة دي وينط على اللي بعدها'))
    case 'TryStatement':
      add(at, tr('Tries the code below; if anything throws an error, jumps to `catch`', 'بيجرّب الكود اللي تحت، ولو حصل إيرور بينط على `catch`'))
      if (n.handler) add(line(n.handler), tr(`If an error happened, handles it here${n.handler.param ? ` (the error is called ${c(n.handler.param)})` : ''}`, `لو حصل إيرور، بيتعامل معاه هنا${n.handler.param ? ` (الإيرور اسمه ${c(n.handler.param)})` : ''}`))
      if (n.finalizer) add(finallyLine(n), tr('Runs at the end either way, error or not', 'بيشتغل في الآخر في كل الأحوال، حصل إيرور أو لأ'))
      return
    case 'ThrowStatement':
      return add(at, tr(`Stops everything with an error: ${d(n.argument)}`, `بيوقف كل حاجة بإيرور: ${d(n.argument)}`))
    case 'ExpressionStatement':
      return add(at, expressionStatement(n.expression))
    case 'ExportDefaultDeclaration':
      if (n.declaration.type === 'FunctionDeclaration' || n.declaration.type === 'ClassDeclaration') {
        statement(n.declaration, (ln, note) => add(ln, ln === at ? note + tr(', and makes it the main export of this file', '، وبيخلّيه الحاجة الأساسية اللي الملف ده بيصدّرها') : note), {})
        return
      }
      return add(at, tr(`Makes ${d(n.declaration)} the main export of this file`, `بيخلّي ${d(n.declaration)} الحاجة الأساسية اللي الملف ده بيصدّرها`))
    case 'ExportNamedDeclaration':
      if (n.declaration) {
        statement(n.declaration, (ln, note) => add(ln, ln === at ? note + tr(', and shares it with other files (export)', '، وبيشاركه مع الملفات التانية (export)') : note), {})
        return
      }
      return add(at, tr(`Shares ${list(n.specifiers.map((s) => c(s, 20)))} with other files`, `بيشارك ${list(n.specifiers.map((s) => c(s, 20)))} مع الملفات التانية`))
    case 'TSInterfaceDeclaration': {
      const keys = n.body.body.map((m) => (m.type === 'TSPropertySignature' || m.type === 'TSMethodSignature' ? c(m.key, 16) : '')).filter(Boolean)
      return add(at, tr(`Describes the shape of ${code(n.id.name)}${keys.length ? `: it has ${list(keys.slice(0, 5))}` : ''} (a TypeScript type, gone when it runs)`, `بيوصف شكل ${code(n.id.name)}${keys.length ? `: فيه ${list(keys.slice(0, 5))}` : ''} (نوع TypeScript، بيختفي وقت التشغيل)`))
    }
    case 'TSTypeAliasDeclaration':
      return add(at, tr(`Names a type ${code(n.id.name)} as ${c(n.typeAnnotation, 36)} (TypeScript only)`, `بيسمّي نوع ${code(n.id.name)} على إنه ${c(n.typeAnnotation, 36)} (TypeScript بس)`))
    case 'TSEnumDeclaration':
      return add(at, tr(`A fixed set of named values ${code(n.id.name)}: ${list(n.body.members.slice(0, 5).map((m) => c(m.id, 16)))}`, `مجموعة قيم ثابتة بأسماء ${code(n.id.name)}: ${list(n.body.members.slice(0, 5).map((m) => c(m.id, 16)))}`))
    case 'TSPropertySignature':
      return add(at, tr(`${c(n.key, 20)}${n.optional ? ' (optional)' : ''} is ${n.typeAnnotation ? c(n.typeAnnotation.typeAnnotation, 30) : 'any value'}`, `${c(n.key, 20)}${n.optional ? ' (اختياري)' : ''} نوعه ${n.typeAnnotation ? c(n.typeAnnotation.typeAnnotation, 30) : 'أي حاجة'}`))
  }
}

const loopVar = (n: B.Node) => (n.type === 'VariableDeclaration' ? c(n.declarations[0].id, 24) : c(n, 24))

/** the line the `else` keyword is on */
function elseLine(n: B.IfStatement): number {
  const between = SRC.slice(n.consequent.end!, n.alternate!.start!)
  const i = between.indexOf('else')
  return i < 0 ? line(n.alternate!) : n.consequent.loc!.end.line + (between.slice(0, i).match(/\n/g)?.length ?? 0)
}
function finallyLine(n: B.TryStatement): number {
  const from = (n.handler ?? n.block).end!
  const between = SRC.slice(from, n.finalizer!.start!)
  const i = between.indexOf('finally')
  return (n.handler ?? n.block).loc!.end.line + (between.slice(0, Math.max(0, i)).match(/\n/g)?.length ?? 0)
}

/** notes for lines inside big expressions (object keys, JSX children, list items), used only where no statement spoke */
function inner(n: B.Node): string | null {
  switch (n.type) {
    case 'ObjectProperty':
      return tr(`${c(n.key, 24)}: set to ${d(n.value)}`, `${c(n.key, 24)}: قيمته ${d(n.value)}`)
    case 'ObjectMethod':
      return tr(`${c(n.key, 24)}: ${fnPhrase(n)}`, `${c(n.key, 24)}: ${fnPhrase(n)}`)
    case 'JSXElement': {
      const name = src(n.openingElement.name)
      const attrs = n.openingElement.attributes.map((a) => (a.type === 'JSXAttribute' ? code(src(a.name)) : tr('spread props', 'props متفرّدة')))
      const handlers = attrs.filter((a) => /^.on[A-Z]/.test(a))
      return (
        tr(`Shows a ${code('<' + name + '>')} element`, `بيعرض عنصر ${code('<' + name + '>')}`) +
        (attrs.length ? tr(` with ${list(attrs.slice(0, 4))}`, ` فيه ${list(attrs.slice(0, 4))}`) : '') +
        (handlers.length ? tr(`; ${list(handlers)} runs code when the user acts`, `؛ ${list(handlers)} بيشغّل كود لما المستخدم يعمل حاجة`) : '')
      )
    }
    case 'JSXText': {
      const t = n.value.trim()
      return t ? tr(`Shows the text ${quote(t.slice(0, 40))}`, `بيعرض النص ${quote(t.slice(0, 40))}`) : null
    }
    case 'JSXExpressionContainer':
      return n.expression.type === 'JSXEmptyExpression' ? null : tr(`Shows the value of ${d(n.expression)}`, `بيعرض قيمة ${d(n.expression)}`)
    case 'JSXAttribute':
      return tr(`Sets the ${code(src(n.name))} property${n.value ? ` to ${n.value.type === 'JSXExpressionContainer' ? d(n.value.expression) : d(n.value)}` : ''}`, `بيحط الخاصية ${code(src(n.name))}${n.value ? ` = ${n.value.type === 'JSXExpressionContainer' ? d(n.value.expression) : d(n.value)}` : ''}`)
    case 'SpreadElement':
      return tr(`Copies in everything from ${d(n.argument)}`, `بينسخ كل حاجة من ${d(n.argument)}`)
    case 'TSPropertySignature':
      return null
    default:
      return null
  }
}

/* ---------- the walk ---------- */

const STATEMENTS = new Set([
  'ImportDeclaration', 'VariableDeclaration', 'FunctionDeclaration', 'ClassDeclaration', 'ClassMethod', 'ClassProperty',
  'ReturnStatement', 'IfStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement', 'WhileStatement', 'DoWhileStatement',
  'SwitchStatement', 'SwitchCase', 'BreakStatement', 'ContinueStatement', 'TryStatement', 'ThrowStatement', 'ExpressionStatement',
  'ExportDefaultDeclaration', 'ExportNamedDeclaration', 'TSInterfaceDeclaration', 'TSTypeAliasDeclaration', 'TSEnumDeclaration',
  'TSPropertySignature',
])
const SKIP_KEYS = new Set(['loc', 'start', 'end', 'extra', 'leadingComments', 'trailingComments', 'innerComments', 'range'])

function children(n: B.Node): B.Node[] {
  const out: B.Node[] = []
  for (const [k, v] of Object.entries(n)) {
    if (SKIP_KEYS.has(k)) continue
    if (Array.isArray(v)) out.push(...v.filter(isNode))
    else if (isNode(v)) out.push(v)
  }
  return out
}

export function explain(source: string, lang: Lang): Result {
  L = lang
  SRC = source
  const raw = source.split('\n')
  const notes = new Map<number, string[]>()
  const add: Add = (ln, note) => {
    const arr = notes.get(ln) ?? []
    const s = sentence(note)
    if (!arr.includes(s)) arr.push(s)
    notes.set(ln, arr)
  }

  let ast: B.File
  try {
    ast = parse(source, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'], errorRecovery: true })
  } catch (e) {
    const err = e as { loc?: { line: number }; message?: string }
    return {
      lines: raw.map((code, i) => ({ n: i + 1, code, notes: [], kind: code.trim() ? 'code' : 'blank' })),
      error: tr(
        `This doesn't read as JavaScript or TypeScript${err.loc ? ` (stuck on line ${err.loc.line})` : ''}. Linewise explains JS, TS, JSX and TSX.`,
        `ده مش مفهوم كـ JavaScript أو TypeScript${err.loc ? ` (وقف عند سطر ${err.loc.line})` : ''}. Linewise بيشرح JS و TS و JSX و TSX.`,
      ),
    }
  }

  // 1. statements, everywhere in the tree
  const all: B.Node[] = []
  const walk = (n: B.Node, parent: B.Node | null) => {
    all.push(n)
    const ownedByParent =
      (parent && (parent.type === 'ExportNamedDeclaration' || parent.type === 'ExportDefaultDeclaration') && parent.declaration === n) ||
      (parent && (parent.type === 'ForOfStatement' || parent.type === 'ForInStatement') && parent.left === n) ||
      (parent?.type === 'ForStatement' && parent.init === n)
    if (STATEMENTS.has(n.type) && !ownedByParent) statement(n, add, { elseIf: parent?.type === 'IfStatement' && parent.alternate === n })
    for (const ch of children(n)) walk(ch, n)
  }
  for (const d0 of ast.program.directives) add(line(d0), tr(`A directive: ${c(d0)} tells the tool or engine how to treat this file`, `تعليمة: ${c(d0)} بتقول للأداة أو المحرك يتعامل مع الملف ده إزاي`))
  for (const s of ast.program.body) walk(s, null)

  // 2. lines still silent: the outermost inner piece that starts there
  for (const n of all) {
    const ln = line(n)
    if (notes.has(ln)) continue
    const note = inner(n)
    if (note) add(ln, note)
  }

  // 3. comments
  const commentLines = new Set<number>()
  for (const cm of ast.comments ?? []) {
    const first = cm.loc!.start.line
    const last = cm.loc!.end.line
    const text = cm.value.replace(/^\*+|\n\s*\*?/g, ' ').replace(/\s+/g, ' ').trim()
    const onOwnLine = raw[first - 1].trim().startsWith(cm.type === 'CommentLine' ? '//' : '/*')
    const said = quote(text.slice(0, 80) + (text.length > 80 ? '…' : ''))
    const note = tr(`A note for people reading the code (it doesn't run): ${said}`, `ملاحظة للناس اللي بتقرا الكود (مش بتتنفّذ): ${said}`)
    if (onOwnLine) {
      add(first, note)
      commentLines.add(first)
      for (let i = first + 1; i <= last; i++) commentLines.add(i)
    } else if (!notes.has(first)) add(first, note)
  }

  // 4. closing lines: `}`, `)`, `</div>` and friends
  const enders = new Map<number, B.Node>()
  for (const n of all) {
    const end = n.loc!.end.line
    if (end === line(n)) continue
    const cur = enders.get(end)
    if (!cur || n.start! < cur.start!) enders.set(end, n)
  }

  const lines: Line[] = raw.map((code, i) => {
    const n = i + 1
    const t = code.trim()
    if (!t) return { n, code, notes: [], kind: 'blank' }
    if (commentLines.has(n) && !notes.has(n)) return { n, code, notes: [], kind: 'comment' }
    if (commentLines.has(n)) return { n, code, notes: notes.get(n)!, kind: 'comment' }
    const own = notes.get(n)
    if (own?.length) return { n, code, notes: own, kind: 'code' }
    const opener = enders.get(n)
    if (/^[\]})>;,]|^<\//.test(t) && opener)
      return { n, code, notes: [tr(`Closes what started on line ${line(opener)}.`, `بيقفل اللي بدأ في سطر ${line(opener)}.`)], kind: 'close' }
    return { n, code, notes: [tr('Continues the line above.', 'تكملة للسطر اللي فوق.')], kind: 'close' }
  })
  return { lines }
}
