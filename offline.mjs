import {readdirSync,readFileSync,writeFileSync} from "node:fs"
import {createHash} from "node:crypto"
const files=readdirSync("dist",{recursive:true,withFileTypes:true}).filter(x=>x.isFile()&&x.name!=="sw.js").map(x=>x.parentPath.slice(4)+"/"+x.name).sort()
const hash=createHash('sha256').update(readFileSync('worker.js'))
for(const f of files)hash.update(readFileSync('dist'+f))
writeFileSync('dist/sw.js','const version="dewibe-'+hash.digest('hex').slice(0,14)+'",files='+JSON.stringify(files.map(x=>x==='/index.html'?'/':x))+';\n'+readFileSync("worker.js","utf8"))
