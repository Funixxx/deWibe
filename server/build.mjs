import {readFileSync,writeFileSync,mkdirSync,readdirSync,cpSync} from 'node:fs'
import {extname} from 'node:path'
const mime={'.mp3':'audio/mpeg','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'}
const assets={}
for(const path of readdirSync('dist',{recursive:true,withFileTypes:true})){
 if(!path.isFile())continue
 const file=path.parentPath+'/'+path.name
 const type=mime[extname(file)]
 if(!type)throw Error(file)
 const binary=!type.startsWith('text')&&!type.startsWith('application')
 assets[file.slice(4)]=[type,readFileSync(file,binary?'base64':'utf8'),binary]
}
mkdirSync('dist/server',{recursive:true})
cpSync('.openai','dist/.openai',{recursive:true})
writeFileSync('dist/server/index.js',readFileSync('server/discovery.mjs','utf8')+'\n'+readFileSync('server/collection.mjs','utf8')+'\n'+readFileSync('server/chat.mjs','utf8')+'\nconst assets='+JSON.stringify(assets)+';\n'+readFileSync('server/worker.mjs','utf8')+'\nasync function ranged'+readFileSync('worker.js','utf8').split('async function ranged')[1])
