import { token, hash } from './api.js'
const [family, name] = process.argv.slice(2)
if (![family, name].every((s) => /^[\p{L}\p{N}_-]{1,32}$/u.test(s || '')))
  throw Error('请提供家庭编号、成员名，仅限文字、数字、下划线和短横线')
const key = token()
console.error('个人访问码（仅交给本人）', key)
console.log(
  "INSERT INTO familyloc.members (id,family,name,access_hash) VALUES ('" +
    token() +
    "','" +
    family +
    "','" +
    name +
    "','" +
    hash(key) +
    "');"
)
