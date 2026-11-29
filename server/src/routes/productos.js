const express=require('express');
const db=require('../db');
const {asyncHandler}=require('../middleware/util');
const router=express.Router();
router.get('/',asyncHandler(async(req,res)=>{
  const search=String(req.query.q||'').trim().slice(0,80);const estado=String(req.query.estado||'');
  const where=[];const args=[];
  if(search){args.push('%'+search.replace(/[\\%_]/g,s=>'\\'+s)+'%');where.push(`(sku ILIKE $${args.length} ESCAPE '\\' OR nombre ILIKE $${args.length} ESCAPE '\\')`);}
  if(['ACTIVO','INACTIVO','DESCONTINUADO'].includes(estado)){args.push(estado);where.push(`estado=$${args.length}`);}
  const r=await db.query(`SELECT id_producto,sku,nombre,categoria,precio_lista,stock_actual,estado FROM bi.v_dim_producto ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY nombre`,args);
  res.json({items:r.rows});
}));
module.exports=router;
