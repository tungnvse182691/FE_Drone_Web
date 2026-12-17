// Compare the two B revisions using a frozen pre-review copy.
const fs=require('node:fs'), path=require('node:path');
const dir=path.resolve(process.argv[2]), out=path.join(dir,'Ket-qua-hien-truong');
const before=fs.readFileSync(path.join(out,'Truoc.html'),'utf8');
const after=fs.readFileSync(path.join(dir,'B-Unslop.html'),'utf8').replace("location.replace('#overview?project=kenh-dong')","location.replace('#results?project=all')");
const html=fs.readFileSync(path.join(__dirname,'compare.html'),'utf8')
 .replace('#overview?project=kenh-dong','#results?project=all')
 .replace('A – Gốc','Trước').replace('B – Unslop','Bản mới')
 .replace('value="results"','value="results" selected')
 .replace('A | Gốc','Trước').replace('B | Unslop','Bản mới')
 .replace('__PAYLOAD__',()=>JSON.stringify([before,after]).replace(/</g,'\\u003c'));
fs.writeFileSync(path.join(out,'So-sanh.html'),html);
fs.writeFileSync(path.join(out,'Ket-qua.html'),after);