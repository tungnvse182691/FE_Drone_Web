// Standalone PM comparison. Unslop by Damir Sokolovsky https://github.com/heydamir/unslop
const fs=require('node:fs'),path=require('node:path');
const out=path.resolve(process.argv[2]||path.join(__dirname,'dist'));
const load=(f,b=false)=>fs.readFileSync(path.join(__dirname,b?'':'../pm-task-1',f),'utf8');
const source=load('index.html');
if(!source.includes(load('preview.css')))throw Error('CSS mismatch');
function bundle(b){
 let count=0;
 let html=source.replace(/<script src="\.\/([a-z]+\.js)"><\/script>/g,(_,f)=>{
 count++;const content=load(f,b&&['crew.js','office.js','flight.js'].includes(f));
 new Function(content);
 return '<script>\n'+content.replace(/<\/script/gi,'<\\/script')+'\n</script>';
 });
 if(count!==9)throw Error('Missing modules');
 if(b){
   const fixed='min="2026-12-16T08:01" value="2026-12-18T17:00"';
   if(!html.includes(fixed))throw Error('Review repair deadline binding');
   const checks=load('validation.js',true);
   new Function(checks);
   html=html.replace(fixed,'${pmInput.deadline()}')
     .replace('id="project-query"','id="project-query" maxlength="255"')
     .replace('id="staff-query"','id="staff-query" maxlength="255"')
     .replace('<script>startPreview();',()=>'<script>\n'+checks+'\n</script><script>startPreview();');
 }
 return b?html.replace('<script>startPreview();',"<script>if(!location.hash) location.replace('#overview?project=kenh-dong');startPreview();"):html;
}
const a=bundle(false),b=process.env.TEST_SHELL?a:bundle(true);
const comparison=load('compare.html',true).replace('__PAYLOAD__',()=>JSON.stringify([a,b]).replace(/</g,'\\u003c'));
fs.mkdirSync(out,{recursive:true});
for(const [file,html] of [['A-Goc.html',a],['B-Unslop.html',b],['So-sanh-AB.html',comparison]]){
 fs.writeFileSync(path.join(out,file),html);
 console.log(file,Buffer.byteLength(html));
}
