'use strict';
const express=require('express');
const db=require('../db');
const {filters,asyncHandler,dateOrNull}=require('../middleware/util');
const {parseOrigen,annotateMonthly,buildCoverageSummary,previousPeriod}=require('../services/periodos-dashboard');
const router=express.Router();
const source='bi.v_ventas_detalle v';
function queryFilters(query){
  const origen=parseOrigen(query.origen);
  const built=filters(query);
  const clauses=built.clauses.slice(),params=built.params.slice();
  if(origen!=='TODOS'){
    params.push(origen);
    clauses.push(`v.origen_dato=$${params.length}`);
  }
  return {origen,where:clauses.length?'WHERE '+clauses.join(' AND '):'',params};
}
router.get('/filters',asyncHandler(async(_req,res)=>{
  const [cat,reg,prod,dates]=await Promise.all([
    db.query('SELECT id_categoria,nombre FROM dw.dim_categoria ORDER BY nombre'),
    db.query('SELECT id_region,nombre FROM dw.dim_region ORDER BY nombre'),
    db.query('SELECT id_producto,nombre,sku FROM dw.dim_producto ORDER BY nombre'),
    db.query(`SELECT to_char(min(fecha),'YYYY-MM-DD') AS min,to_char(max(fecha),'YYYY-MM-DD') AS max FROM dw.dim_calendario WHERE id_fecha IN (SELECT min(id_fecha) FROM dw.fact_ventas UNION ALL SELECT max(id_fecha) FROM dw.fact_ventas)`)
  ]);
  res.json({categorias:cat.rows,regiones:reg.rows,productos:prod.rows,fechas:dates.rows[0]});
}));
router.get('/overview',asyncHandler(async(req,res)=>{
  const {where,params,origen}=queryFilters(req.query);
  // La cobertura del conjunto SIMULADO es global; importar unas pocas filas no amplía ese intervalo.
  const [base,mensual,categorias,regiones,top,coverage]=await Promise.all([
    db.query(`SELECT COALESCE(sum(v.importe_total),0)::float8 AS ventas,COALESCE(sum(v.cantidad),0)::int AS unidades,COUNT(DISTINCT v.numero_documento)::int AS transacciones,COUNT(*)::int AS lineas,COUNT(DISTINCT v.id_producto)::int AS productos FROM ${source} ${where}`,params),
    db.query(`SELECT v.anio_mes,to_char(min(v.fecha),'YYYY-MM') AS etiqueta,sum(v.importe_total)::float8 AS ventas FROM ${source} ${where} GROUP BY v.anio_mes ORDER BY v.anio_mes`,params),
    db.query(`SELECT v.categoria AS nombre,sum(v.importe_total)::float8 AS ventas FROM ${source} ${where} GROUP BY v.categoria ORDER BY ventas DESC`,params),
    db.query(`SELECT v.region AS nombre,sum(v.importe_total)::float8 AS ventas FROM ${source} ${where} GROUP BY v.region ORDER BY ventas DESC`,params),
    db.query(`SELECT v.producto AS nombre,v.sku,sum(v.importe_total)::float8 AS ventas,sum(v.cantidad)::int AS unidades FROM ${source} ${where} GROUP BY v.producto,v.sku ORDER BY ventas DESC LIMIT 8`,params),
    db.query(`SELECT to_char(min(c.fecha),'YYYY-MM-DD') AS desde,to_char(max(c.fecha),'YYYY-MM-DD') AS hasta FROM dw.fact_ventas f JOIN dw.dim_calendario c ON c.id_fecha=f.id_fecha WHERE f.origen_dato='SIMULADO'`)
  ]);
  const kpis=base.rows[0];kpis.ticket=kpis.transacciones?Number((kpis.ventas/kpis.transacciones).toFixed(2)):0;
  const f=dateOrNull(req.query.from),t=dateOrNull(req.query.to);
  const context={origen,from:f,to:t,simDesde:coverage.rows[0]?.desde||null,simHasta:coverage.rows[0]?.hasta||null};
  const meses=annotateMonthly(mensual.rows,context),resumenCobertura=buildCoverageSummary(meses,context);
  let growth=null;
  // No se calcula crecimiento sobre ventanas incompletas o importaciones sin garantía de cobertura.
  if(f&&t&&origen!=='IMPORTADO'&&!resumenCobertura.hay_incompletos){
    const prev=previousPeriod(f,t);
    const prevFilters=queryFilters({...req.query,from:prev.from,to:prev.to});
    const anterior=await db.query(`SELECT COALESCE(sum(v.importe_total),0)::float8 AS ventas FROM ${source} ${prevFilters.where}`,prevFilters.params);
    const prevVentas=anterior.rows[0]?.ventas||0;
    if(prevVentas>0)growth=Number(((kpis.ventas-prevVentas)/prevVentas*100).toFixed(2));
  }
  res.json({
    kpis:{...kpis,crecimiento:growth},mensual:meses,categorias:categorias.rows,regiones:regiones.rows,top:top.rows,
    meta:{moneda:'PEN',origen,fuente_simulada:{desde:context.simDesde,hasta:context.simHasta},cobertura:resumenCobertura}
  });
}));
module.exports=router;
