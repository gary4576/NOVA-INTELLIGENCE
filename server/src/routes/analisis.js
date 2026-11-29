'use strict';
const express=require('express');
const db=require('../db');
const {asyncHandler}=require('../middleware/util');
const {validarFiltros,resumirPareto}=require('../services/pareto');
const router=express.Router();

// Todos los productos aparecen (incluidos los 0 ingresos, clase C).
// El filtro de origen está dentro del LEFT JOIN para no excluirlos.
const SQL=`
WITH ventas AS (
  SELECT p.sku, p.nombre AS producto, k.nombre AS categoria,
         COALESCE(SUM(f.importe_total),0)::numeric(18,2) AS ingresos,
         COALESCE(SUM(f.cantidad),0)::bigint AS unidades
  FROM dw.dim_producto p
  JOIN dw.dim_categoria k ON k.id_categoria=p.id_categoria
  LEFT JOIN dw.fact_ventas f ON f.id_producto=p.id_producto
       AND f.id_fecha BETWEEN $1 AND $2
       AND ($3='TODOS' OR f.origen_dato=$3)
  GROUP BY p.id_producto,p.sku,p.nombre,k.nombre
), ordenadas AS (
  SELECT sku,producto,categoria,ingresos,unidades,
       SUM(ingresos) OVER (ORDER BY ingresos DESC, sku ASC
         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS acumulado
  FROM ventas
)
SELECT sku,producto,categoria,ingresos,unidades,acumulado
FROM ordenadas ORDER BY ingresos DESC, sku ASC`;
router.get('/abc',asyncHandler(async(req,res)=>{
  const f=validarFiltros(req.query);
  const result=await db.query(SQL,[f.desdeId,f.hastaId,f.origen]);
  const datos=resumirPareto(result.rows);
  res.set('Cache-Control','no-store');
  res.json({filtros:{desde:f.desde,hasta:f.hasta,origen:f.origen},
    metodologia:'ABC por ingresos netos: clase A hasta superar 80 % acumulado, B hasta superar 95 %, resto C. El artículo que cruza el límite se incluye en el grupo anterior.',
    advertencia:'Datos SIMULADO son sintéticos académicos. Ingresos no equivalen a margen ni rentabilidad. No se infieren causas ni riesgo de rotura de stock.',
    ...datos});
}));
module.exports=router;
