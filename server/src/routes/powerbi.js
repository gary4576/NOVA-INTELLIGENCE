'use strict';
const express=require('express');
const db=require('../db');
const {asyncHandler}=require('../middleware/util');
const router=express.Router();
router.get('/estado',asyncHandler(async(_req,res)=>{
 const [views,counts,access]=await Promise.all([
  db.query(`SELECT table_name nombre FROM information_schema.views WHERE table_schema='bi' ORDER BY table_name`),
  db.query(`SELECT (SELECT COUNT(*) FROM bi.v_fact_ventas)::bigint AS lineas,
    (SELECT COUNT(*) FROM bi.v_dim_producto)::int AS productos,
    (SELECT COUNT(*) FROM bi.v_dim_calendario)::int AS dias`),
  db.query(`SELECT has_table_privilege('nova_bi','bi.v_fact_ventas','SELECT') AS puede_leer_hechos,
    has_table_privilege('nova_bi','dw.fact_ventas','SELECT') AS puede_leer_tabla_base`)
 ]);
 res.set('Cache-Control','no-store');
 res.json({conexion_postgresql:'OK',powerbi_desktop_conectado:false,
  comentario:'Las vistas PostgreSQL responden. Power BI Desktop necesita su propia conexión local; este chequeo no significa que exista un PBIX o un informe embebido.',
  fuente:'PostgreSQL 19 / esquema bi',vistas:views.rows.map(x=>x.nombre),conteos:counts.rows[0],
  privilegios:access.rows[0]});
}));
module.exports=router;
