const express=require('express');const bcrypt=require('bcryptjs');
const db=require('../db');const config=require('../config');const {asyncHandler,intOrNull}=require('../middleware/util');
const router=express.Router();
router.get('/usuarios',asyncHandler(async(req,res)=>{
 const r=await db.query(`SELECT u.id_usuario,u.email,u.nombre,u.activo,u.creado_en,u.ultimo_login,r.nombre AS rol FROM auth.usuarios u JOIN auth.roles r ON r.id_rol=u.id_rol ORDER BY u.id_usuario`);
 res.json({items:r.rows});
}));
router.post('/usuarios',asyncHandler(async(req,res)=>{
 const {nombre,email,password,rol}=req.body||{};
 if(!nombre||String(nombre).trim().length>120||!/^\S+@\S+\.\S+$/.test(String(email||''))||!password||String(password).length<12||String(password).length>128||!['admin','analista'].includes(rol))return res.status(400).json({error:'Completa nombre, correo válido, rol y contraseña de 12 a 128 caracteres.'});
 if (rol==='admin' && !config.allowAdminCreation) return res.status(403).json({error:'Solo el administrador principal puede existir. Las cuentas nuevas deben ser analistas.'});
 const digest=await bcrypt.hash(String(password),12);
 try{const r=await db.query(`INSERT INTO auth.usuarios(nombre,email,password_hash,id_rol) SELECT $1,$2,$3,id_rol FROM auth.roles WHERE nombre=$4 RETURNING id_usuario,nombre,email,activo`,[String(nombre).trim(),String(email).trim().toLowerCase(),digest,rol]);res.status(201).json({user:r.rows[0]});}
 catch(e){if(e.code==='23505')return res.status(409).json({error:'Ya existe un usuario con ese correo.'});throw e;}
}));
router.patch('/usuarios/:id',asyncHandler(async(req,res)=>{
 const id=intOrNull(req.params.id);const activo=req.body?.activo;
 if(typeof activo!=='boolean')return res.status(400).json({error:'El campo activo debe ser true o false.'});
 if(id===req.auth.id&&!activo)return res.status(400).json({error:'No puedes desactivar tu propia cuenta.'});
 const r=await db.query('UPDATE auth.usuarios SET activo=$1 WHERE id_usuario=$2 RETURNING id_usuario,activo',[activo,id]);
 if(!r.rowCount)return res.status(404).json({error:'Usuario no encontrado'});res.json({user:r.rows[0]});
}));
module.exports=router;
