// Contabilidad por fondos. Las conciliaciones referencian registros, no los borran.
const FONDOS = {ordinario:'Fondo ordinario', alumnos:'Fondos de los alumnos', graduacion:'Graduación', talonarios:'Talonarios Kermesse 2026'};
const sumMontos = xs => xs.reduce((s,x)=>s+Number(x.monto||0),0);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now() + Math.floor(Math.random()*1000);
function stableJSON(v) {
  return JSON.stringify(v,(_,x)=>x && !Array.isArray(x) && typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
}
let editingGradId = null;
let editingGradBefore = null;
let editingTalonId = null;

function contabilidadConfirmada(data) {
  const c=data.contabilidad||{};
  if(Object.hasOwn(c,'aplicada'))return c;
  // Confirmación expresa del usuario el 01-12-2026. No inferir por monto solamente.
  // Stand Kermesse #1791496310227 es un gasto ordinario adicional; NO es el CPM 2025.
  const ingreso=data.ingresosExtras.find(x=>x.id===1784638389875&&Number(x.monto)===154700);
  const gasto=data.gastos.find(x=>x.id===1784638147815&&Number(x.monto)===46450);
  if(Number(data.saldoInicial)!==253404||!ingreso||!gasto)return c;
  return {...c,aplicada:true,version:1,cpm2025Id:null,feriaIngresoId:ingreso.id,feriaGastoId:gasto.id,feriaFondo:'alumnos',cuotasTalonarios:[1793369197687],confirmadaPor:'Instrucción del titular',confirmadaEn:'2026-12-01',criterioCPM:'Stand Kermesse es gasto adicional ordinario; CPM 2025 incluido una vez en apertura neta'};
}

function esTalonario(p) {
  return p.fondo==='talonarios' || (DB.contabilidad?.cuotasTalonarios||[1793369197687]).includes(p.cuotaId);
}
function cuotasOrdinarias() { return DB.cuotas.filter(c=>!esTalonario({cuotaId:c.id})); }
function pagosTalonarios() { return DB.pagos.filter(esTalonario); }
function familiasTalonarios() {
  const ids = new Set([...(DB.talonarios||[]).map(x=>x.alumnoId), ...pagosTalonarios().map(x=>x.alumnoId)]);
  return [...ids].map(alumnoId=>({alumnoId,...(DB.talonarios||[]).find(x=>x.alumnoId===alumnoId)}));
}
function fondoMovimiento(tipo, x) {
  const c = DB.contabilidad;
  if (c?.aplicada) {
    if (tipo==='ingreso' && x.id===c.feriaIngresoId) return c.feriaFondo;
    if (tipo==='gasto' && x.id===c.feriaGastoId) return c.feriaFondo;
    if (tipo==='gasto' && x.id===c.cpm2025Id) return 'alumnos';
  }
  if(tipo==='gasto' && !x.fondo && (DB.contabilidad?.gastosGraduacion||[1784637876914]).includes(x.id))return 'graduacion';
  return x.fondo || 'ordinario';
}
function getFondos() {
  const c = DB.contabilidad;
  const aplicada = !!c?.aplicada;
  const fondos = {ordinario:aplicada?43904:Number(DB.saldoInicial||0), alumnos:aplicada?209500:0, graduacion:0, talonarios:0};
  // Si el aporte no existía en gastos se incluye aquí, una sola vez.
  if (aplicada && !c.cpm2025Id) fondos.alumnos -= 32000;
  DB.pagos.forEach(p=>fondos[esTalonario(p)?'talonarios':'ordinario']+=Number(p.monto));
  fondos.graduacion += sumMontos(DB.cuotasGrad||[]);
  (DB.ingresosExtras||[]).forEach(x=>fondos[fondoMovimiento('ingreso',x)]+=Number(x.monto));
  DB.gastos.forEach(x=>fondos[fondoMovimiento('gasto',x)]-=Number(x.monto));
  return {...fondos,total:Object.values(fondos).reduce((s,x)=>s+x,0),aplicada};
}
function pendienteCurso(a) {
  return cuotasOrdinarias().reduce((s,c)=>s+Math.max(0,Number(c.monto)-sumMontos(DB.pagos.filter(p=>p.alumnoId===a.id && p.cuotaId===c.id))),0);
}
function renderFondosResumen() {
  const f=getFondos();
  document.getElementById('stats-grid').innerHTML=Object.entries(FONDOS).map(([k,label])=>`<div class="stat-card"><div class="label">${label}</div><div class="value ${f[k]<0?'red':'green'}">${fmt(f[k])}</div><div class="sub">${{ordinario:'Saldo ordinario + cuotas − gastos ordinarios',alumnos:'Reservado. Sin egresos ordinarios.',graduacion:'Pagos de graduación − gastos asociados',talonarios:'Recaudación de las 17 familias participantes'}[k]}</div></div>`).join('');
  const pendientes=DB.alumnos.reduce((s,a)=>s+pendienteCurso(a),0);
  document.getElementById('flujo-proyectado').innerHTML=`<div class="table-card" style="padding:22px;margin-bottom:24px"><h3>Saldo total: ${fmt(f.total)}</h3><p>Suma de los cuatro fondos. Disponible para gastos ordinarios: <strong>${fmt(f.ordinario)}</strong>.</p><p>Cuotas ordinarias pendientes: ${fmt(pendientes)} · Total proyectado: ${fmt(f.total+pendientes)}</p>
  ${!f.aplicada?'<p class="alert alert-info">Conciliación pendiente: los fondos muestran la clasificación histórica. Debe revisarse la apertura y los aportes CPM antes de aplicar la separación de 2026.</p>':`<details><summary>Conciliación y trazabilidad de apertura</summary><p>Recibido: $253.404 = ordinario $43.904 + Kermesse 2025 $209.500. Aporte CPM: −$32.000. Alumnos neto: $177.500.</p><p>Feria 2026: $154.700 − $46.450 = $108.250 · ${esc(FONDOS[DB.contabilidad.feriaFondo])}.</p><p>El aporte CPM 2025 ${DB.contabilidad.cpm2025Id?'está vinculado al gasto existente #'+DB.contabilidad.cpm2025Id:'se incluye en la apertura neta; no se agrega otro gasto'}. Los movimientos originales se conservan.</p></details>`}
  ${isDelegate?'<button class="btn-ghost" onclick="openConciliacion()">Revisar conciliación de fondos</button>':''}</div>`;
  const movs=[...DB.pagos.map(x=>({...x,tipo:'ingreso',descripcion:`${esTalonario(x)?'Talonarios':'Cuota'}: ${alumnoNombre(x.alumnoId)}`})),...(DB.ingresosExtras||[]).map(x=>({...x,tipo:'ingreso'})),...(DB.cuotasGrad||[]).map(x=>({...x,tipo:'ingreso',descripcion:`Graduación: ${alumnoNombre(x.alumnoId)}`})),...DB.gastos.map(x=>({...x,tipo:'gasto'}))].sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||'')).slice(0,10);
  document.getElementById('tbl-movimientos').innerHTML=movs.map(x=>`<tr><td>${fmtDate(x.fecha)}</td><td>${esc(x.descripcion)}</td><td>${x.tipo==='ingreso'?'Ingreso':'Gasto'}</td><td>${x.tipo==='ingreso'?'+':'−'}${fmt(x.monto)}</td></tr>`).join('')||'<tr><td colspan="4">Sin movimientos</td></tr>';
}
function openConciliacion() {
  if(!isDelegate)return;
  const c=DB.contabilidad||{};
  const opciones=(xs,selected)=>xs.map(x=>`<option value="${x.id}" ${x.id===selected?'selected':''}>${esc(x.descripcion)} · ${fmt(x.monto)} · ${esc(x.fecha)}</option>`).join('');
  document.getElementById('conciliacion-fields').innerHTML=`<p>La apertura será $43.904 ordinarios + $177.500 alumnos netos. Se reemplaza el cómputo de apertura de ${fmt(DB.saldoInicial)}; el valor histórico se conserva.</p><div class="form-field"><label>Aporte CPM $32.000 de Kermesse 2025</label><select id="cf-cpm"><option value="" ${!c.aplicada?'selected':''}>Selecciona para confirmar</option><option value="nuevo" ${c.aplicada&&!c.cpm2025Id?'selected':''}>No existe en gastos: incluirlo solo en apertura</option>${opciones(DB.gastos.filter(x=>Number(x.monto)===32000),c.cpm2025Id)}</select></div><div class="form-field"><label>Ingreso Feria de las pulgas $154.700</label><select id="cf-ingreso"><option value="nuevo">No registrado: agregar movimiento sin fecha conocida</option>${opciones(DB.ingresosExtras.filter(x=>Number(x.monto)===154700),c.feriaIngresoId||1784638389875)}</select></div><div class="form-field"><label>Aporte barra SIEB $46.450</label><select id="cf-egreso"><option value="nuevo">No registrado: agregar movimiento sin fecha conocida</option>${opciones(DB.gastos.filter(x=>Number(x.monto)===46450),c.feriaGastoId||1784638147815)}</select></div><div class="form-field"><label>Destino de la feria neta $108.250</label><select id="cf-fondo"><option value="">Selecciona el destino confirmado</option><option value="alumnos" ${c.feriaFondo==='alumnos'?'selected':''}>Fondos protegidos de los alumnos</option><option value="ordinario" ${c.feriaFondo==='ordinario'?'selected':''}>Fondo ordinario</option></select></div><p>Se respaldará el documento anterior en Firebase antes de guardar. No se eliminan registros ni se agrega una segunda recaudación.</p>`;
  openModal('modal-conciliacion');
}
function applyConciliacion() {
  if(!isDelegate)return;
  const val=id=>document.getElementById(id).value;
  const cpm=val('cf-cpm'), ingreso=val('cf-ingreso'), egreso=val('cf-egreso'), fondo=val('cf-fondo');
  if(!cpm||!fondo)return alert('Confirma el aporte CPM y el destino de la feria.');
  if(DB.contabilidad?.aplicada && (ingreso==='nuevo'||egreso==='nuevo'))return alert('Selecciona los movimientos ya conciliados; no se duplicarán.');
  if(!confirm('¿Aplicar apertura ordinaria $43.904, alumnos netos $177.500 y feria neta $108.250 con los movimientos seleccionados?'))return;
  const ingresoId=ingreso==='nuevo'?uid():Number(ingreso), gastoId=egreso==='nuevo'?uid()+1:Number(egreso);
  if(ingreso==='nuevo')DB.ingresosExtras.push({id:ingresoId,descripcion:'Feria de las pulgas 2026',categoria:'Feria / Bazar',monto:154700,fecha:'',notas:'Conciliación; fecha original no informada',registradoPor:currentUser});
  if(egreso==='nuevo')DB.gastos.push({id:gastoId,descripcion:'Aporte CPM barra SIEB interescolar 2026',categoria:'Eventos',monto:46450,fecha:'',notas:'Conciliación; fecha original no informada',registradoPor:currentUser});
  DB.contabilidad={...DB.contabilidad,aplicada:true,version:1,cpm2025Id:cpm==='nuevo'?null:Number(cpm),feriaIngresoId:ingresoId,feriaGastoId:gastoId,feriaFondo:fondo,cuotasTalonarios:DB.contabilidad?.cuotasTalonarios||[1793369197687],confirmadaPor:currentUser,confirmadaEn:new Date().toISOString()};
  addLog('Aplicó conciliación 2026: '+JSON.stringify(DB.contabilidad));
  closeModal('modal-conciliacion');renderResumen();
}
function movimientoConciliado(tipo,id) {
  const c=DB.contabilidad;
  return c?.aplicada && (tipo==='ingreso'?c.feriaIngresoId===id:c.feriaGastoId===id||c.cpm2025Id===id);
}

function renderTalonarios() {
  const familias=familiasTalonarios();
  document.getElementById('talonarios-actions').innerHTML=isDelegate?'<button class="btn-primary" onclick="openTalonario()">Agregar familia / editar asignación</button> <button class="btn-ghost" onclick="openTalonPago()">Registrar entrega</button>':'';
  document.getElementById('talonarios-info').textContent=`${familias.length} de 17 familias incorporadas · Recaudado: ${fmt(sumMontos(pagosTalonarios()))}. Se conservan los pagos históricos; las asignaciones pendientes se completan con información confirmada.`;
  document.getElementById('tbl-talonarios').innerHTML=familias.map(a=>{
    const pagos=pagosTalonarios().filter(p=>p.alumnoId===a.alumnoId), total=sumMontos(pagos), esperado=a.esperado;
    return `<tr><td>${esc(alumnoNombre(a.alumnoId))}</td><td>${a.cantidad??'Sin informar'}</td><td>${esperado==null?'Sin informar':fmt(esperado)}</td><td>${fmt(total)}${pagos.map(p=>`<div>${fmtDate(p.fecha)} · ${fmt(p.monto)} ${isDelegate?`<button class="btn-ghost" onclick="openTalonPago(${p.id})">Editar</button> <button class="btn-danger" onclick="delTalonPago(${p.id})">Eliminar</button>`:''}</div>`).join('')}</td><td>${esperado==null?'Asignación pendiente':fmt(Math.max(0,esperado-total))}</td><td>${esperado==null?'Por confirmar':total>=esperado?'Pagado':total>0?'Parcial':'Pendiente'}</td><td>${isDelegate?`<button class="btn-ghost" onclick="openTalonario(${a.alumnoId})">Asignación</button>`:''}</td></tr>`;
  }).join('')||'<tr><td colspan="7">Incorpora gradualmente las familias confirmadas. No se presume una nómina.</td></tr>';
}
function openTalonario(alumnoId) {
  if(!isDelegate)return;
  const a=(DB.talonarios||[]).find(x=>x.alumnoId===alumnoId);
  document.getElementById('mt-familia').innerHTML=DB.alumnos.map(x=>`<option value="${x.id}" ${x.id===alumnoId?'selected':''}>${esc(x.nombre)}</option>`).join('');
  document.getElementById('mt-cantidad').value=a?.cantidad??'';
  document.getElementById('mt-esperado').value=a?.esperado??'';
  openModal('modal-talonario');
}
function saveTalonario() {
  if(!isDelegate)return;
  const alumnoId=Number(document.getElementById('mt-familia').value);
  const cantidad=document.getElementById('mt-cantidad').value, esperado=document.getElementById('mt-esperado').value;
  if(!DB.alumnos.some(a=>a.id===alumnoId))return alert('Selecciona una familia.');
  if((cantidad!==''&&(!Number.isSafeInteger(Number(cantidad))||Number(cantidad)<0))||(esperado!==''&&(!Number.isSafeInteger(Number(esperado))||Number(esperado)<0)))return alert('Usa cantidades y pesos enteros no negativos.');
  if(!familiasTalonarios().some(a=>a.alumnoId===alumnoId)&&familiasTalonarios().length>=17)return alert('Ya están incorporadas las 17 familias.');
  DB.talonarios=DB.talonarios||[];
  const a=DB.talonarios.find(x=>x.alumnoId===alumnoId), campos={alumnoId,cantidad:cantidad===''?null:Number(cantidad),esperado:esperado===''?null:Number(esperado)};
  if(a)Object.assign(a,campos);else DB.talonarios.push(campos);
  addLog('Actualizó asignación talonarios: '+alumnoNombre(alumnoId));closeModal('modal-talonario');renderTalonarios();
}
function openTalonPago(id) {
  if(!isDelegate)return;
  const p=pagosTalonarios().find(x=>x.id===id);
  editingTalonId=p?.id??null;
  document.getElementById('mtp-familia').innerHTML=familiasTalonarios().map(a=>`<option value="${a.alumnoId}" ${a.alumnoId===p?.alumnoId?'selected':''}>${esc(alumnoNombre(a.alumnoId))}</option>`).join('');
  document.getElementById('mtp-monto').value=p?.monto??'';
  document.getElementById('mtp-fecha').value=p?.fecha||today();
  document.getElementById('mtp-notas').value=p?.notas||'';
  openModal('modal-talon-pago');
}
function saveTalonPago() {
  if(!isDelegate)return;
  const alumnoId=Number(document.getElementById('mtp-familia').value),monto=Number(document.getElementById('mtp-monto').value),fecha=document.getElementById('mtp-fecha').value,notas=document.getElementById('mtp-notas').value.trim();
  if(!familiasTalonarios().some(a=>a.alumnoId===alumnoId)||!Number.isSafeInteger(monto)||monto<=0||!fecha)return alert('Selecciona una familia incorporada, un monto entero positivo y una fecha.');
  const p=DB.pagos.find(x=>x.id===editingTalonId),datos={alumnoId,monto,fecha,notas,fondo:'talonarios'};
  if(editingTalonId&&!p)return alert('El registro ya no existe.');
  if(p)Object.assign(p,datos);else DB.pagos.push({...datos,id:uid(),cuotaId:(DB.contabilidad?.cuotasTalonarios||[1793369197687])[0],registradoPor:currentUser});
  addLog(`${p?'Editó':'Registró'} entrega talonarios: ${alumnoNombre(alumnoId)} ${fmt(monto)}`);closeModal('modal-talon-pago');renderTalonarios();renderResumen();
}
function delTalonPago(id) {
  if(!isDelegate||!confirm('¿Eliminar esta entrega?'))return;
  DB.pagos=DB.pagos.filter(x=>x.id!==id);addLog('Eliminó entrega de talonarios #'+id);renderTalonarios();renderResumen();
}
function editGradPago(id) {
  if(!isDelegate)return;
  const p=DB.cuotasGrad.find(x=>x.id===id);if(!p)return;
  openGradModal(p.alumnoId);editingGradId=id;
  editingGradBefore=stableJSON(p);
  document.querySelector('#modal-grad h3').textContent='Editar pago de graduación';
  document.getElementById('mg2-monto').value=p.monto;
  document.getElementById('mg2-fecha').value=p.fecha;
  document.getElementById('mg2-notas').value=p.notas||'';
}
function renumerarGrad() {
  const conteo={};
  [...DB.cuotasGrad].sort((a,b)=>a.fecha.localeCompare(b.fecha)||a.id-b.id).forEach(p=>{p.ncuota=conteo[p.alumnoId]=(conteo[p.alumnoId]||0)+1;});
}
