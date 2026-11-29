'use strict';
// NOVA: cobertura de fuente, no equivale a auditoria de ventas reales.
const ORIGENES=['SIMULADO','IMPORTADO','TODOS'];
function parseOrigen(value){
  const origin=value===undefined||value===null||value===''?'SIMULADO':String(value).toUpperCase();
  if(!ORIGENES.includes(origin))throw Object.assign(new Error('Origen no válido. Usa SIMULADO, IMPORTADO o TODOS.'),{status:400});
  return origin;
}
function monthEnd(ym){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym))throw new Error('Mes inválido: '+ym);
  const [year,month]=ym.split('-').map(Number);
  const last=new Date(Date.UTC(year,month,0)).getUTCDate();
  return `${ym}-${String(last).padStart(2,'0')}`;
}
function classifyMonth(ym,{origen='SIMULADO',from=null,to=null,simDesde=null,simHasta=null}={}){
  const primero=ym+'-01',ultimo=monthEnd(ym);
  if((from&&from>primero)||(to&&to<ultimo))return {estado:'PARCIAL',razon:'El filtro de fechas abarca solo parte de este mes.'};
  if(origen==='IMPORTADO')return {estado:'NO_VERIFICADA',razon:'Un CSV importado no prueba cobertura completa del mes.'};
  if(simDesde&&simHasta&&simDesde<=primero&&simHasta>=ultimo)
    return {estado:'COMPLETO',razon:'Mes dentro de la cobertura del conjunto simulado.'};
  return {estado:'PARCIAL',razon:'Fuera del intervalo de meses completos del conjunto simulado.'};
}
function annotateMonthly(rows,context){
  return rows.map(x=>({...x,...classifyMonth(x.etiqueta,context)}));
}
function buildCoverageSummary(rows,context){
  const incomplete=rows.filter(x=>x.estado!=='COMPLETO');
  if(!rows.length)return {hay_incompletos:false,meses_advertidos:0,ultimo_mes:null,aviso:'No hay ventas en el período y origen seleccionados.'};
  let aviso='Los meses de la fuente simulada se muestran con cobertura completa dentro de su intervalo; no se garantiza cobertura real de negocio.';
  if(context.origen==='IMPORTADO')aviso='Las importaciones CSV no garantizan cobertura mensual: los puntos se muestran como cobertura no verificada; no interpretes sus caídas como disminución de demanda.';
  else if(incomplete.length)aviso=`${incomplete.length} mes(es) con cobertura parcial (señalados en naranja). No interpretes esas caídas como descenso real de ventas. Si mezclas orígenes, usa el filtro SIMULADO para analizar la tendencia histórica.`;
  return {hay_incompletos:incomplete.length>0,meses_advertidos:incomplete.length,ultimo_mes:rows[rows.length-1].etiqueta,aviso};
}
function previousPeriod(from,to){
  if(!from||!to)return null;
  const start=Date.parse(from+'T00:00:00Z'),end=Date.parse(to+'T00:00:00Z');
  const duration=(end-start)/86400000+1;
  const fmt=ms=>new Date(ms).toISOString().slice(0,10);
  return {from:fmt(start-duration*86400000),to:fmt(start-86400000)};
}
module.exports={parseOrigen,monthEnd,classifyMonth,annotateMonthly,buildCoverageSummary,previousPeriod};
