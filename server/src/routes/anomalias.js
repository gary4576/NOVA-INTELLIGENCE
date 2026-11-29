'use strict';
const express=require('express');
const db=require('../db');
const {asyncHandler}=require('../middleware/util');
const {validarFiltros}=require('../services/pareto');
const {mondayOnOrAfter,evaluarAnomalias}=require('../services/anomalias');
const router=express.Router();
router.get('/',asyncHandler(async(req,res)=>{
 const f=validarFiltros(req.query);
 const sku=String(req.query.sku||'').trim();
 if(sku && !/^[A-Za-z0-9-]{1,30}$/.test(sku))return res.status(400).json({error:'SKU inválido.'});
 const inicioContexto=new Date(mondayOnOrAfter(f.desde)-8*7*86400000).toISOString().slice(0,10);
 const r=await Promise.all([
  db.query(`SELECT p.sku,p.nombre,p.estado,k.nombre AS categoria
      FROM dw.dim_producto p JOIN dw.dim_categoria k ON k.id_categoria=p.id_categoria
      ORDER BY p.sku`),
  db.query(`SELECT p.sku,to_char(c.inicio_semana,'YYYY-MM-DD') AS semana,
          SUM(v.cantidad)::bigint AS unidades
    FROM dw.fact_ventas v JOIN dw.dim_producto p ON p.id_producto=v.id_producto
    JOIN dw.dim_calendario c ON c.id_fecha=v.id_fecha
    WHERE v.id_fecha BETWEEN $1 AND $2 AND ($3='TODOS' OR v.origen_dato=$3)
    GROUP BY p.sku,c.inicio_semana`,
    [Number(inicioContexto.replaceAll('-','')),f.hastaId,f.origen]),
  db.query(`SELECT to_char(MAX(c.fecha),'YYYY-MM-DD') AS ultima, to_char(MIN(c.fecha),'YYYY-MM-DD') AS primera
    FROM dw.fact_ventas v JOIN dw.dim_calendario c ON c.id_fecha=v.id_fecha
    WHERE v.id_fecha <= $1 AND ($2='TODOS' OR v.origen_dato=$2)`,[f.hastaId,f.origen])
 ]);
 const datos=evaluarAnomalias({productos:r[0].rows,filas:r[1].rows,desde:f.desde,hasta:f.hasta,
   ultimaFecha:r[2].rows[0].ultima,primeraFecha:r[2].rows[0].primera,origen:f.origen,sku});
 res.set('Cache-Control','no-store');res.json(datos);
}));
module.exports=router;
