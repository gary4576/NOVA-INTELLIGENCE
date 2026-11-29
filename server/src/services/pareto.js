'use strict';
// Clasificación ABC basada en la contribución acumulada anterior al producto.
// El artículo que cruza 80 % sigue siendo A; el que cruza 95 % sigue siendo B.
function claseABC(ventas, total, acumuladoAnterior) {
  if (!(total > 0) || !(ventas > 0)) return 'C';
  if (acumuladoAnterior < total * 0.80) return 'A';
  if (acumuladoAnterior < total * 0.95) return 'B';
  return 'C';
}
function fechaValida(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const d=new Date(value+'T00:00:00Z');
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10)===value;
}
function validarFiltros(input) {
  const desde=input.desde || '2026-01-01';
  const hasta=input.hasta || '2026-10-31';
  const origen=input.origen || 'SIMULADO';
  if (!fechaValida(desde) || !fechaValida(hasta) || desde>hasta) {
    const err=new Error('Rango de fechas inválido.');err.status=400;throw err;
  }
  if (!['SIMULADO','IMPORTADO','TODOS'].includes(origen)) {
    const err=new Error('Origen de datos inválido.');err.status=400;throw err;
  }
  if ((Date.parse(hasta)-Date.parse(desde))/86400000 > 365*5+2){
    const err=new Error('El rango máximo es cinco años.');err.status=400;throw err;
  }
  return {desde,hasta,origen,desdeId:Number(desde.replaceAll('-','')),hastaId:Number(hasta.replaceAll('-',''))};
}
function resumirPareto(raw) {
  const datos=raw.map(x=>({
    sku:x.sku, producto:x.producto, categoria:x.categoria,
    ingresos:Number(x.ingresos), unidades:Number(x.unidades),
    acumulado:Number(x.acumulado)
  }));
  const total=datos.length?datos.at(-1).acumulado:0;
  const conteos={A:0,B:0,C:0};const ingresosPorClase={A:0,B:0,C:0};
  const productos=datos.map(x=>{
    const clase=claseABC(x.ingresos,total,x.acumulado-x.ingresos);
    conteos[clase]+=1;ingresosPorClase[clase]+=x.ingresos;
    return {...x,clase,participacion:total?Number((x.ingresos/total*100).toFixed(2)):0,
      porcentaje_acumulado:total?Number((x.acumulado/total*100).toFixed(2)):0};
  });
  const a=ingresosPorClase.A;
  return {productos, resumen:{total, productos_catalogo:productos.length,
    productos_con_ventas:productos.filter(x=>x.ingresos>0).length,
    conteos,ingresos_por_clase:ingresosPorClase,
    porcentaje_a:total?Number((a/total*100).toFixed(2)):0,
    top4_pct:total?Number((productos.slice(0,4).reduce((s,x)=>s+x.ingresos,0)/total*100).toFixed(2)):0}};
}
module.exports={claseABC,fechaValida,validarFiltros,resumirPareto};
