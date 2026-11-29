'use strict';
const {resumirPareto}=require('./pareto');

const PISO_WAPE=25; // umbral de revisión orientativo, NO garantía de precisión
function armarInteligencia({ventas,anomalias,metricas=[],corrida=null,calidad=null,origen='SIMULADO',desde,hasta}){
  const {productos,resumen}=resumirPareto(ventas);
  const metricasSku=new Map();
  for(const m of metricas){
    if(!m.sku || !m.datos_suficientes || m.wape===null || m.wape===undefined) continue;
    if(!metricasSku.has(m.sku))metricasSku.set(m.sku,[]);
    metricasSku.get(m.sku).push(m);
  }
  const indicios=new Map();
  for(const a of (anomalias?.alertas||[])){
    if(!indicios.has(a.sku))indicios.set(a.sku,[]);
    indicios.get(a.sku).push(a);
  }
  const evaluable=origen==='SIMULADO' && anomalias?.resumen?.evaluacion_suficiente===true;
  const recommendations=productos.map(p=>{
    const signals=indicios.get(p.sku)||[];
    const ultima=signals.length?signals.reduce((a,b)=>a.semana>b.semana?a:b):null;
    const diasDesdeSenal=ultima?(Date.parse(hasta+'T00:00:00Z')-Date.parse(ultima.semana+'T00:00:00Z'))/86400000:null;
    const reciente=ultima && diasDesdeSenal>=0 && diasDesdeSenal<=28;
    const modelos=metricasSku.get(p.sku)||[];
    const validos=modelos.filter(m=>Number(m.n_prueba)>=8 && Number.isFinite(Number(m.wape)));
    validos.sort((a,b)=>Number(a.wape)-Number(b.wape));
    const mejor=validos[0]||null;
    const baseline=validos.find(m=>m.es_linea_base)||null;
    const wape=mejor?Number(mejor.wape):null;
    const valida=Boolean(mejor && wape<=PISO_WAPE);
    const evidencias=[];
    evidencias.push(`${p.clase}: ${p.participacion.toFixed(2)} % de ingresos; ${p.unidades} unidades en el filtro`);
    if(ultima){evidencias.push(`Señal ${ultima.tipo.toLowerCase()} en semana ${ultima.semana}: ${ultima.unidades} u. frente a referencia ${ultima.base} u.`);}
    if(mejor){evidencias.push(`Pronóstico ${mejor.modelo}: WAPE ${wape.toFixed(2)} % en ${mejor.n_prueba} puntos de prueba`);}
    else evidencias.push('Sin evaluación predictiva comparable para este filtro y origen');
    let prioridad='SEGUIMIENTO',accion='Revisar la evolución con más datos antes de decidir cambios comerciales.';
    let motivo='Sin evidencia suficiente para recomendar una acción operativa específica.';
    if(resumen.total<=0){prioridad='SIN DATOS';accion='Ampliar el periodo de análisis o la fuente.';motivo='No se registraron ventas en el filtro.';}
    else if(origen!=='SIMULADO'){
      prioridad='EXPLORATORIA';accion='Examinar consistencia y representatividad de esta fuente antes de decidir.';
      motivo='Fuentes importadas o mezcladas: no se utilizan las alertas ni predicciones simuladas para justificar acciones.';
    }else if(p.clase==='A' && evaluable && reciente && ultima?.tipo==='CAIDA'){
      prioridad='ALTA';accion='Investigar la caída reciente y contrastar ventas con inventario histórico, promociones y operación.';
      motivo='Producto de alta contribución con señal estadística de caída. No se conoce su causa.';
    }else if(p.clase==='A' && evaluable && reciente && ultima?.tipo==='PICO'){
      prioridad='MEDIA';accion='Revisar si el pico responde a estacionalidad o promociones antes de ajustar la reposición.';
      motivo='Producto de alta contribución con señal de demanda elevada.';
    }else if(p.clase==='A'){
      prioridad='SEGUIMIENTO';accion='Monitorear ventas y disponibilidad; no cambiar el stock solo por el ranking.';
      motivo='Alta contribución a ingresos, sin señal destacada de caída en el conjunto analizado.';
    }else if(p.ingresos===0){
      prioridad='INVESTIGAR';accion='Comprobar si el producto estaba disponible y si el catálogo sigue vigente.';
      motivo='Producto sin ventas registradas en el periodo; no equivale a falta de demanda.';
    }else if(p.clase==='B' && reciente){
      prioridad='MEDIA';accion='Analizar variación y revisar si su contribución cambia en periodos siguientes.';
      motivo='Participación intermedia con señal estadística destacada.';
    }else if(p.clase==='C'){
      prioridad='EXPLORATORIA';accion='Evaluar margen, rotación y objetivos comerciales antes de modificar el catálogo.';
      motivo='Baja contribución de ingresos; no se dispone de costos para medir rentabilidad.';
    }
    if(!valida && prioridad==='SEGUIMIENTO' && p.clase==='A' && mejor){
      motivo+=' El modelo tiene WAPE superior al umbral orientativo de 25 %.';
    }
    return {sku:p.sku,producto:p.producto,categoria:p.categoria,clase:p.clase,
      ingresos:p.ingresos,unidades:p.unidades,participacion:p.participacion,
      prioridad,motivo,accion,evidencias,senal:ultima?{tipo:ultima.tipo,semana:ultima.semana,unidades:ultima.unidades,base:ultima.base}:null,
      pronostico:mejor?{modelo:mejor.modelo,wape,n_prueba:Number(mejor.n_prueba),baseline_wape:baseline?Number(baseline.wape):null,
        util_para_revision:valida,fecha_corte:corrida?.fecha_corte||null}:null};
  });
  const prioridades={ALTA:0,MEDIA:1,INVESTIGAR:2,SEGUIMIENTO:3,EXPLORATORIA:4,'SIN DATOS':5};
  recommendations.sort((a,b)=>(prioridades[a.prioridad]??6)-(prioridades[b.prioridad]??6)||b.ingresos-a.ingresos||a.sku.localeCompare(b.sku));
  const accionesAltas=recommendations.filter(x=>x.prioridad==='ALTA').length;
  return {filtros:{desde,hasta,origen},resumen:{ventas_netas:resumen.total,productos:resumen.productos_catalogo,
       productos_con_ventas:resumen.productos_con_ventas,grupo_a:resumen.conteos.A,participacion_a:resumen.porcentaje_a,
       alertas:(anomalias?.resumen?.alertas||0),alertas_prioritarias:accionesAltas,
       evaluacion_anomalias:evaluable,corrida_id:corrida?.id_corrida||null,
       pronosticos_con_evaluacion:recommendations.filter(x=>x.pronostico).length,
       importaciones:calidad||null},
    metodologia:{abc:'Clasificación ABC por ingresos netos acumulados, con artículo que cruza 80 % incluido en A y 95 % en B.',
       anomalias:anomalias?.metodologia||'No disponible',
       pronosticos:'Se compara WAPE en evaluación cronológica; se identifica la corrida COMPLETADA y fuente coincidente. Umbral orientativo <=25 %, no garantía.',
       evidencia:'Los hallazgos son señales y las acciones son hipótesis de análisis. Sin datos de margen, promociones e inventario histórico no se puede atribuir una causa.'},
    advertencias:[
      'Empresa ficticia y ventas iniciales simuladas: las conclusiones ilustran una metodología, no describen un comercio real.',
      'La clasificación ABC es por INGRESOS, no por ganancia neta ni rentabilidad.',
      origen!=='SIMULADO'?'No se extrapolan señales ni modelos simulados al origen importado o mixto.':null,
      !corrida?'No hay corrida de pronóstico compatible con este origen y rango; no se usan métricas de otra fuente.':null,
      anomalias?.advertencia||null,
      'Las señales de Anomalías que se cruzan aquí corresponden a las 50 alertas destacadas del módulo; no se afirma cobertura exhaustiva por producto.'
    ].filter(Boolean),
    acciones:recommendations};
}
module.exports={armarInteligencia,PISO_WAPE};
