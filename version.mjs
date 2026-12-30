// Pone en index.html la huella de cuenta.js para que el navegador no use una copia antigua.
import {readFileSync,writeFileSync} from 'node:fs';import {createHash} from 'node:crypto';
const h=createHash('sha1').update(readFileSync('docs/cuenta.js')).digest('hex').slice(0,8),p='docs/index.html';
writeFileSync(p,readFileSync(p,'utf8').replace(/cuenta\.js\?v=\w+/,'cuenta.js?v='+h));
