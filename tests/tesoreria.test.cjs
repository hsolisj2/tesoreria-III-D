const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const path=require('path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const inline=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n');
new vm.Script(inline);
const nodes={};const node=id=>nodes[id]||=( {value:'',textContent:'',innerHTML:'',style:{},classList:{add(){},remove(){}},addEventListener(){}} );
const alerts=[];
const ctx=vm.createContext({console,setTimeout:()=>1,clearTimeout(){},URLSearchParams,location:{search:''},window:{addEventListener(){}},document:{getElementById:node,querySelector:node,querySelectorAll:()=>[]},alert:s=>alerts.push(s),confirm:()=>true});
vm.runInContext(fs.readFileSync(path.join(root,'fondos.js'),'utf8'),ctx);
vm.runInContext(inline.slice(0,inline.indexOf('\npopulateDelegadoSelect();\nif(new URLSearchParams')),ctx); // omit startup and all Firebase connections
const run=s=>vm.runInContext(s,ctx);
// Datos ficticios para regresión; ninguna conexión a Firebase.
const raw={saldoInicial:253404,alumnos:Array.from({length:31},(_,i)=>({id:i+1,nombre:'Familia ficticia '+(i+1)})),delegados:[{id:1,nombre:'Prueba',pin:'0000'}],cuotas:[{id:1,nombre:'Cuota curso',monto:15000},{id:1793369197687,nombre:'Talonario Kermesse',monto:30000}],pagos:[...Array.from({length:31},(_,i)=>({id:i+1,alumnoId:i+1,cuotaId:1,monto:15000,fecha:'2026-03-31'})),...Array.from({length:6},(_,i)=>({id:100+i,alumnoId:i+1,cuotaId:1793369197687,monto:30000,fecha:'2026-11-01'}))],cuotasGrad:Array.from({length:34},(_,i)=>({id:200+i,alumnoId:i%31+1,monto:50000,fecha:'2026-06-01',registradoPor:'Prueba'})),planesGrad:{},log:[],ingresosExtras:[{id:1784638389875,monto:154700,descripcion:'Feria de las pulgas',fecha:'2026-05-16'}],gastos:[{id:1784638147815,monto:46450,descripcion:'CPM barra SIEB',fecha:'2026-05-17'},{id:1791496310227,monto:32000,descripcion:'Stand Kermesse',fecha:'2026-10-07'},{id:1784637876914,monto:125000,descripcion:'Abono graduación',fecha:'2026-04-01'},{id:400,monto:10000,descripcion:'Gasto ficticio',fecha:'2026-05-01'}]};
ctx.raw=raw;
run('DB=migrateData(raw);isDelegate=true;currentUser="Prueba";');
assert.equal(run('DB.alumnos.length'),31);assert.equal(run('DB.cuotasGrad.length'),34);
assert.equal(run('sumMontos(pagosTalonarios())'),180000);assert.equal(run('familiasTalonarios().length'),6);
assert.equal(run('sumMontos(DB.pagos.filter(p=>!esTalonario(p)))'),465000);
assert.equal(run('cuotasOrdinarias().length'),1);
assert.equal(run('getFondos().aplicada'),true);
assert.equal(run('getFondos().alumnos'),285750);
assert.equal(run('fondoMovimiento("gasto",DB.gastos.find(g=>g.id===1791496310227))'),'ordinario');
assert.equal(run('getFondos().total'),253404-32000+465000+180000+154700+run('sumMontos(DB.cuotasGrad)')-run('sumMontos(DB.gastos)'));
assert.equal(run('pendienteCurso(DB.alumnos[0])'),0);
assert.equal(run('stableJSON(flattenDB(migrateData(flattenDB(DB))))'),run('stableJSON(flattenDB(DB))'));
run('DB.planesGrad={1:"A",2:"B"};');
assert.equal(run('migrateData(flattenDB(DB)).planesGrad[1]'),'A');
// Financial reconciliation against all existing payments and expenses.
run('DB.contabilidad={aplicada:true,cpm2025Id:1791496310227,feriaIngresoId:1784638389875,feriaGastoId:1784638147815,feriaFondo:"alumnos"}; DB.gastos.find(g=>g.id===1784637876914).fondo="graduacion";');
assert.equal(run('getFondos().alumnos'),285750);
assert.equal(run('getFondos().ordinario'),DBordinary=43904+465000-(run('sumMontos(DB.gastos)')-125000-32000-46450));
assert.equal(run('getFondos().graduacion'),run('sumMontos(DB.cuotasGrad)')-125000);
assert.equal(run('getFondos().total'),253404+465000+180000+154700+run('sumMontos(DB.cuotasGrad)')-run('sumMontos(DB.gastos)'));
const total=run('getFondos().total');run('DB.contabilidad.feriaFondo="ordinario";');assert.equal(run('getFondos().total'),total);assert.equal(run('getFondos().alumnos'),177500);
// No existing CPM expense: include the 32k only in net opening.
run('DB.gastos=DB.gastos.filter(g=>g.id!==1791496310227);DB.contabilidad.cpm2025Id=null;');assert.equal(run('getFondos().total'),total);
// Graduation edit, family reassignment, history and no duplicate.
run('editingGradId=DB.cuotasGrad[0].id;globalThis.oldGrad=JSON.parse(JSON.stringify(DB.cuotasGrad[0]));globalThis.count=DB.cuotasGrad.length;');
node('mg2-alumno').value='2';node('mg2-monto').value='65000';node('mg2-fecha').value='2026-12-01';node('mg2-notas').value='Corrección';
run('saveGradPago()');assert.equal(run('DB.cuotasGrad.length'),run('count'));
assert.equal(run('DB.cuotasGrad.find(x=>x.id===oldGrad.id).alumnoId'),2);
assert.equal(run('DB.cuotasGrad.find(x=>x.id===oldGrad.id).monto'),65000);
assert.equal(run('DB.cuotasGrad.find(x=>x.id===oldGrad.id).registradoPor'),run('oldGrad.registradoPor'));
assert.ok(run('DB.log[0].accion.includes("Antes:")'));
const before=run('stableJSON(DB.cuotasGrad)');node('mg2-monto').value='-1';run('saveGradPago()');assert.equal(run('stableJSON(DB.cuotasGrad)'),before);
// Editing modal must not change the amount upon family selection.
run('editingGradId=oldGrad.id;');node('mg2-monto').value='65000';run('updateGradModalForAlumno()');assert.equal(node('mg2-monto').value,'65000');
// 17-family cap and incremental assignment, including partial payments.
run('DB.talonarios=DB.alumnos.slice(0,17).map(a=>({alumnoId:a.id,cantidad:1,esperado:30000}));DB.pagos=DB.pagos.filter(p=>!esTalonario(p));');
node('mt-familia').value='18';node('mt-cantidad').value='1';node('mt-esperado').value='30000';run('saveTalonario()');assert.equal(run('familiasTalonarios().length'),17);
node('mtp-familia').value='1';node('mtp-monto').value='10000';node('mtp-fecha').value='2026-12-01';node('mtp-notas').value='Parcial';run('saveTalonPago()');assert.equal(run('sumMontos(pagosTalonarios())'),10000);
run('editingTalonId=pagosTalonarios()[0].id;');node('mtp-monto').value='15000';run('saveTalonPago()');assert.equal(run('pagosTalonarios().length'),1);assert.equal(run('getFondos().talonarios'),15000);
run('renderResumen();renderGraduacion();renderTalonarios();renderReportes();renderPendientes();');
// Read-only users cannot execute the new write actions.
const unchanged=run('stableJSON(DB)');run('isDelegate=false;saveGradPago();saveTalonPago();saveTalonario();applyConciliacion();');assert.equal(run('stableJSON(DB)'),unchanged);
console.log('PASS: synthetic fixture regression, four-fund conservation, single CPM deduction, plan persistence, graduation reassignment, partial talonarios, 17-family cap, rendering, public guards.');
// Optimistic persistence: atomic backup and no overwrite on concurrent edits.
(async()=>{
 run('isDelegate=true;saveBlocked=false;savePending=true;saveInFlight=false;persistedBase=stableJSON(flattenDB(DB));globalThis.remote=flattenDB(DB);DB.saldoInicialDesc="Cambio probado";docRef={};');
 const writes=[];ctx.writes=writes;
 run('firestore={runTransaction:async cb=>cb({get:async()=>({exists:true,data:()=>remote}),set:(...args)=>writes.push(args)})};');
 await run('flushData()');assert.equal(writes.length,1);assert.equal(run('saveBlocked'),false);
 assert.equal(writes[0][0],run('docRef'));
 const backup=JSON.parse(writes[0][1].respaldoAnterior);
 assert.equal(backup.datos.saldoInicial,run('remote.saldoInicial'));
 assert.equal(backup.datos.saldoInicialDesc,run('remote.saldoInicialDesc'));
 assert.equal(writes[0][1].saldoInicialDesc,'Cambio probado');
 ctx.saved=writes[0][1];run('remote=saved;DB=migrateData(remote);DB.saldoInicialDesc="Segundo cambio";savePending=true;');writes.length=0;
 await run('flushData()');assert.equal(writes.length,1);assert.equal(run('saveBlocked'),false);
 assert.equal(JSON.parse(writes[0][1].respaldoAnterior).datos.saldoInicialDesc,'Cambio probado');
 assert.equal(Object.hasOwn(JSON.parse(writes[0][1].respaldoAnterior).datos,'respaldoAnterior'),false);
 run('remote={...remote,saldoInicial:999};savePending=true;backupDone=false;');writes.length=0;
 await run('flushData()');assert.equal(writes.length,0);assert.equal(run('saveBlocked'),true);
 run('setSyncStatus(true)');assert.equal(node('sync-text').textContent,'Cambios sin guardar');
 console.log('PASS: atomic backup in the authorized document, consecutive saves without recursive backups, conflict rejection, truthful sync status.');
})().catch(e=>{console.error(e);process.exitCode=1;});
