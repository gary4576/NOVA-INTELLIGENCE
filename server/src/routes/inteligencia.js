'use strict';
const express=require('express');
const db=require('../db');
const {asyncHandler}=require('../middleware/util');
const {validarFiltros}=require('../services/pareto');
const {mondayOnOrAfter,evaluarAnomalias}=require('../services/anomalias');
const {armarInteligencia}=require('../services/inteligencia');
const router=express.Router();
const ABC_SQL=`WITH ventas AS (
 SELECT p.id_producto,p.sku,p.nombre AS producto,k.nombre AS categoria,
 COALESCE(SUM(f.importe_total),0)::numeric(18,2) AS ingresos,
 COALESCE(SUM(f.cantidad),0)::bigint AS unidades
 FROM dw.dim_producto p JOIN dw.dim_categoria k ON p.id_categoria=k.id_categoria
 LEFT JOIN dw.fact_ventas f ON f.id_producto=p.id_producto AND f.id_fecha BETWEEN $1 AND $2
 AND ($3='TODOS' OR f.origen_dato=$3)
 GROUP BY p.id_producto,p.sku,p.nombre,k.nombre
), orden AS (SELECT *,SUM(ingresos) OVER (ORDER BY ingresos DESC,sku ASC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS acumulado FROM ventas)
SELECT sku,producto,categoria,ingresos,unidades,acumulado FROM orden ORDER BY ingresos DESC,sku ASC`;
router.get('/resumen',asyncHandler(async(req,res)=>{
 const f=validarFiltros(req.query);
 const contexto=new Date(mondayOnOrAfter(f.desde)-8*7*86400000).toISOString().slice(0,10);
 const contextoId=Number(contexto.replaceAll('-',''));
 const corridaEligible=f.origen==='SIMULADO';
 const [ventas,catalogo,semanal,extremos,latest,calidad]=await Promise.all([
   db.query(ABC_SQL,[f.desdeId,f.hastaId,f.origen]),
   db.query(`SELECT p.sku,p.nombre,p.estado,k.nombre AS categoria FROM dw.dim_producto p JOIN dw.dim_categoria k ON k.id_categoria=p.id_categoria ORDER BY p.sku`),
   db.query(`SELECT p.sku,to_char(c.inicio_semana,'YYYY-MM-DD') semana,SUM(v.cantidad)::bigint AS unidades
    FROM dw.fact_ventas v JOIN dw.dim_producto p ON v.id_producto=p.id_producto
    JOIN dw.dim_calendario c ON v.id_fecha=c.id_fecha
    WHERE v.id_fecha BETWEEN $1 AND $2 AND ($3='TODOS' OR v.origen_dato=$3)
    GROUP BY p.sku,c.inicio_semana`,[contextoId,f.hastaId,f.origen]),
   db.query(`SELECT to_char(MAX(c.fecha),'YYYY-MM-DD') ultima,to_char(MIN(c.fecha),'YYYY-MM-DD') primera
    FROM dw.fact_ventas v JOIN dw.dim_calendario c ON v.id_fecha=c.id_fecha
    WHERE v.id_fecha <= $1 AND ($2='TODOS' OR v.origen_dato=$2)`,[f.hastaId,f.origen]),
   corridaEligible?db.query(`SELECT id_corrida,to_char(fecha_corte,'YYYY-MM-DD') fecha_corte
      FROM analytics.corridas_modelo WHERE nivel='PRODUCTO' AND estado='COMPLETADA'
      AND parametros->>'fuente'=$1 AND fecha_corte BETWEEN $2::date AND $3::date
      ORDER BY id_corrida DESC LIMIT 1`,[f.origen,f.desde,f.hasta]):Promise.resolve({rows:[]}),
   db.query(`SELECT COUNT(*)::int AS ejecuciones,
     COALESCE(SUM(total_procesados),0)::int AS procesados,
     COALESCE(SUM(total_aceptados),0)::int AS aceptados,
     COALESCE(SUM(total_rechazados),0)::int AS rechazados
    FROM etl.historial_importaciones WHERE estado='COMPLETADA'`)
 ]);
 const corrida=latest.rows[0]||null;
 const metrics=corrida?await db.query(`SELECT p.sku,m.modelo,m.es_linea_base,m.datos_suficientes,m.n_prueba,m.wape
   FROM analytics.metricas_modelo m JOIN dw.dim_producto p ON p.id_producto=m.id_producto
   WHERE m.id_corrida=$1`,[corrida.id_corrida]):{rows:[]};
 const anomalies=evaluarAnomalias({productos:catalogo.rows,filas:semanal.rows,
   desde:f.desde,hasta:f.hasta,primeraFecha:extremos.rows[0].primera,
   ultimaFecha:extremos.rows[0].ultima,origen:f.origen,sku:''});
 const result=armarInteligencia({ventas:ventas.rows,anomalias:anomalies,
   metricas:metrics.rows,corrida,calidad:calidad.rows[0],origen:f.origen,desde:f.desde,hasta:f.hasta});
 res.set('Cache-Control','no-store');res.json(result);
}));
module.exports=router;
