'use strict';
const DAY=86400000, WEEK=7*DAY;
const utc = s => new Date(`${s}T00:00:00Z`);
const iso = ms => new Date(ms).toISOString().slice(0,10);
const mondayOnOrAfter = date => { const t=utc(date).getTime();const dow=(new Date(t).getUTCDay()+6)%7;return t+(dow===0?0:7-dow)*DAY; };
const sundayOnOrBefore = date => {const t=utc(date).getTime();const dow=(new Date(t).getUTCDay()+6)%7;return t-((dow+1)%7)*DAY;};
const median = values=>{
 if (!values.length)return 0;
 const a=[...values].sort((x,y)=>x-y),m=a.length>>1;
 return a.length%2?a[m]:(a[m-1]+a[m])/2;
};
function evaluarPunto(actual,previos){
 if(previos.length<8)return null;
 const base=median(previos);
 const mad=median(previos.map(v=>Math.abs(v-base)));
 const margen=Math.max(3*1.4826*mad,0.40*base,12);
 const diferencia=actual-base;
 const anomalia=Math.abs(diferencia)>margen && (base>=5 || actual>=20);
 return {base:Number(base.toFixed(2)),margen:Number(margen.toFixed(2)),
    inferior:Math.max(0,Number((base-margen).toFixed(2))),
    superior:Number((base+margen).toFixed(2)),
    anomalía:anomalia,tipo:!anomalia?'NORMAL':diferencia>0?'PICO':'CAIDA',
    desvio: Number(diferencia.toFixed(2)),
    intensidad:Number((Math.abs(diferencia)/margen).toFixed(2))};
}
function evaluarAnomalias({productos,filas,desde,hasta,ultimaFecha,primeraFecha,origen,sku}){
 const inicio=mondayOnOrAfter(desde),endRec=sundayOnOrBefore(ultimaFecha||'1900-01-01');
 const final=Math.min(sundayOnOrBefore(hasta),endRec);
 const semanas=[];
 for(let t=inicio;t<=final;t+=WEEK)semanas.push(iso(t));
 const observados=new Map(); const fechasFuente=new Set();
 for(const f of filas){
  if(!observados.has(f.sku))observados.set(f.sku,new Map());
  observados.get(f.sku).set(f.semana,Number(f.unidades));
  if(Number(f.unidades)>0)fechasFuente.add(f.semana);
 }
 const catalogo=productos.filter(p=>p.estado==='ACTIVO');
 const insuficienteFuente=origen==='TODOS' || (origen==='IMPORTADO' && fechasFuente.size<8);
 const all=[];const porProducto=new Map();
 for(const p of catalogo){
  const mapa=observados.get(p.sku)||new Map();
  const puntos=[];
  for(const semana of semanas){
   const hist=[];
   for(let i=8;i>=1;i--){const key=iso(utc(semana).getTime()-i*WEEK);hist.push(mapa.get(key)||0);}
   const actual=mapa.get(semana)||0;
   const historiaDisponible=primeraFecha && (utc(semana).getTime()-8*WEEK)>=utc(primeraFecha).getTime();
   const resultado=historiaDisponible?evaluarPunto(actual,hist):null;
   const punto={semana,unidades:actual,...resultado};
   puntos.push(punto);
   if(!insuficienteFuente && resultado?.anomalía){
     all.push({sku:p.sku,producto:p.nombre,categoria:p.categoria,semana,
       unidades:actual,base:resultado.base,limite_inferior:resultado.inferior,
       limite_superior:resultado.superior,tipo:resultado.tipo,
       intensidad:resultado.intensidad,desvio:resultado.desvio});
   }
  }
  porProducto.set(p.sku,puntos);
 }
 all.sort((a,b)=>b.intensidad-a.intensidad||b.semana.localeCompare(a.semana));
 const elegido=catalogo.some(p=>p.sku===sku)?sku:(catalogo[0]?.sku||null);
 const alertas=all.slice(0,50);
 const haySemanasSuficientes=semanas.length>=8;
 const aviso=origen==='TODOS'?'No se calculan alertas sobre fuentes mezcladas. Selecciona SIMULADO o IMPORTADO por separado.':
    insuficienteFuente?'Origen importado con menos de 8 semanas observadas. No hay evidencia suficiente para detectar anomalías con este método.':
    !haySemanasSuficientes?'Período insuficiente: selecciona al menos 8 semanas completas.':
    'Alertas estadísticas orientativas: pueden reflejar promociones, estacionalidad, cierres o ruido. No demuestran causas, fraude ni errores de datos.';
 const advertencia=aviso;
 return {periodo:{desde,hasta,ultima_fecha_fuente:ultimaFecha,primera_semana:semanas[0]||null,
      ultima_semana:semanas.at(-1)||null,semanas_completas:semanas.length,origen},
   metodologia:'Mediana móvil de las 8 semanas previas. Señal si |unidades-mediana| > máx(3×1.4826×MAD,40% mediana,12), con filtro mínimo de volumen. Solo semanas cerradas y productos actualmente activos. Los ceros en semanas sin registro se interpretan como cero ventas solo para la fuente simulada completa.',
   advertencia,
   resumen:{alertas:insuficienteFuente?0:all.length,picos:insuficienteFuente?0:all.filter(x=>x.tipo==='PICO').length,
      caidas:insuficienteFuente?0:all.filter(x=>x.tipo==='CAIDA').length,productos_analizados:catalogo.length,
      productos_con_alertas:insuficienteFuente?0:new Set(all.map(x=>x.sku)).size,
      evaluacion_suficiente:haySemanasSuficientes&&!insuficienteFuente},
   catalogo:catalogo.map(p=>({sku:p.sku,producto:p.nombre})),
   seleccionado:elegido,serie:insuficienteFuente?[]:porProducto.get(elegido)||[],alertas:insuficienteFuente?[]:alertas};
}
module.exports={median,mondayOnOrAfter,sundayOnOrBefore,evaluarPunto,evaluarAnomalias};
