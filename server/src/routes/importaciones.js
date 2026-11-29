const express=require('express');const multer=require('multer');const crypto=require('node:crypto');const fs=require('node:fs/promises');const path=require('node:path');
const db=require('../db');const config=require('../config');
const {asyncHandler,intOrNull}=require('../middleware/util');
const router=express.Router();const {requireRole}=require('../middleware/auth');
router.use(requireRole('admin')); // historial y carga ETL solo para administradores
const storage=multer.diskStorage({destination:(_req,_file,cb)=>cb(null,config.uploadsPath),filename:(_req,_file,cb)=>cb(null,`${Date.now()}_${crypto.randomBytes(12).toString('hex')}.csv`)});
const upload=multer({storage,limits:{fileSize:10*1024*1024,files:1},fileFilter:(_req,file,cb)=>cb(null,/\.csv$/i.test(file.originalname))});
router.get('/',asyncHandler(async(req,res)=>{
 const r=await db.query(`SELECT id_importacion,archivo_nombre,archivo_bytes,estado,total_procesados,total_aceptados,total_rechazados,mensaje_error,iniciado_en,finalizado_en FROM etl.historial_importaciones ORDER BY id_importacion DESC LIMIT 30`);
 res.json({items:r.rows});
}));
router.get('/:id/errores',asyncHandler(async(req,res)=>{
 const id=intOrNull(req.params.id);
 const r=await db.query('SELECT fila_numero,campo,codigo_error,mensaje,valor_original FROM etl.errores_importacion WHERE id_importacion=$1 ORDER BY fila_numero LIMIT 100',[id]);res.json({items:r.rows});
}));
router.post('/',requireRole('admin'),upload.single('archivo'),asyncHandler(async(req,res)=>{
 if(!req.file)return res.status(400).json({error:'Selecciona un archivo .csv válido (máximo 10 MB).'});
 const pathname=req.file.path;
 try{
  const bytes=await fs.readFile(pathname);const hash=crypto.createHash('sha256').update(bytes).digest('hex');
  let created;
  try{const r=await db.query(`INSERT INTO etl.historial_importaciones(archivo_nombre,archivo_sha256,archivo_bytes,id_usuario) VALUES($1,$2,$3,$4) RETURNING id_importacion`,[path.basename(req.file.originalname).slice(0,255),hash,bytes.length,req.auth.id]);created=r.rows[0];}
  catch(e){if(e.code==='23505')return res.status(409).json({error:'Este archivo ya está importándose o fue importado previamente.'});throw e;}
  let failure='';
  try{
   const response=await fetch(config.pythonUrl+'/internal/import',{method:'POST',headers:{'content-type':'application/json','x-nova-service-key':config.serviceKey},body:JSON.stringify({id_importacion:created.id_importacion,filename:path.basename(pathname)}),signal:AbortSignal.timeout(120000)});
   const data=await response.json().catch(()=>({}));if(!response.ok)failure=data.detail||data.error||'El servicio ETL respondió con error.';
  }catch(e){failure=`Servicio ETL no disponible: ${e.message}`;}
  if(failure){await db.query(`UPDATE etl.historial_importaciones SET estado='FALLIDA',mensaje_error=$2,finalizado_en=now() WHERE id_importacion=$1 AND estado='EN_PROCESO'`,[created.id_importacion,String(failure).slice(0,1000)]);return res.status(503).json({error:failure,id_importacion:created.id_importacion});}
  const state=await db.query('SELECT estado,total_aceptados,total_rechazados,mensaje_error FROM etl.historial_importaciones WHERE id_importacion=$1',[created.id_importacion]);
  res.status(201).json({id_importacion:created.id_importacion,...state.rows[0]});
 }finally{await fs.unlink(pathname).catch(()=>{});}
}));
module.exports=router;
