const express=require('express');const db=require('../db');const config=require('../config');
const {asyncHandler,intOrNull}=require('../middleware/util');const router=express.Router();const {requireRole}=require('../middleware/auth');
router.get('/resultados',asyncHandler(async(req,res)=>{
 const runs=await db.query(`SELECT c.id_corrida,c.nivel,c.granularidad,c.horizonte,to_char(c.fecha_corte,'YYYY-MM-DD') fecha_corte,c.estado,c.parametros,c.iniciado_en,c.finalizado_en,c.mensaje_error FROM analytics.corridas_modelo c ORDER BY id_corrida DESC LIMIT 15`);
 const runId=intOrNull(req.query.id_corrida)||runs.rows.find(x=>x.estado==='COMPLETADA')?.id_corrida;
 if(!runId)return res.json({corridas:runs.rows,metricas:[],predicciones:[]});
 const [metrics,predictions]=await Promise.all([
  db.query(`SELECT m.*,COALESCE(p.nombre,k.nombre,'Total') AS serie FROM analytics.metricas_modelo m LEFT JOIN dw.dim_producto p ON m.id_producto=p.id_producto LEFT JOIN dw.dim_categoria k ON m.id_categoria=k.id_categoria WHERE m.id_corrida=$1 ORDER BY serie,es_linea_base DESC`,[runId]),
  db.query(`SELECT p.id_producto,p.id_categoria,COALESCE(d.nombre,k.nombre,'Total') AS serie,p.modelo,p.tipo,to_char(p.periodo,'YYYY-MM-DD') AS periodo,p.valor_real,p.valor_predicho,p.limite_inferior,p.limite_superior FROM analytics.predicciones p LEFT JOIN dw.dim_producto d ON p.id_producto=d.id_producto LEFT JOIN dw.dim_categoria k ON p.id_categoria=k.id_categoria WHERE p.id_corrida=$1 ORDER BY serie,p.periodo`,[runId])
 ]);
 res.json({corridas:runs.rows,id_corrida:runId,metricas:metrics.rows,predicciones:predictions.rows});
}));
router.post('/ejecutar',requireRole('admin'),asyncHandler(async(req,res)=>{
 const nivel=String(req.body?.nivel||'PRODUCTO').toUpperCase();
 if(!['PRODUCTO','CATEGORIA'].includes(nivel))return res.status(400).json({error:'Nivel inválido'});
 try{
  const response=await fetch(config.pythonUrl+'/internal/forecast',{method:'POST',headers:{'content-type':'application/json','x-nova-service-key':config.serviceKey},body:JSON.stringify({nivel}),signal:AbortSignal.timeout(180000)});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)return res.status(503).json({error:payload.detail||'No se pudo ejecutar el pronóstico.'});
  res.status(201).json(payload);
 }catch(e){res.status(503).json({error:'Servicio de predicción Python no disponible: '+e.message});}
}));
module.exports=router;
